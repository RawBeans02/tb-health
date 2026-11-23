// Rules for every file in worker/ that a test can read for (MY-CARE-PLAN 3.2, 5.5, T10).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AUDIT_ACTIONS } from '../../../worker/db/audit.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));
// worker/node_modules is the account library's own folder (worker/package.json), not ours.
const files = (readdirSync(join(root, 'worker'), { recursive: true }) as string[])
  .filter((name) => name.endsWith('.ts') && !name.startsWith('node_modules'))
  .map((name) => ({ name: `worker/${name}`, text: readFileSync(join(root, 'worker', name), 'utf8') }));
const matching = (pattern: RegExp, except: string[] = []): string[] => files.filter((file) => !except.includes(file.name) && pattern.test(file.text)).map((file) => file.name);

describe('worker/', () => {
  it('has files to check', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('writes to the log only through log.ts (T10)', () => {
    expect(matching(/\bconsole\./, ['worker/log.ts'])).toEqual([]);
  });

  it("uses Node's APIs only for the PIN hash's scrypt (pin.ts, nodejs_compat)", () => {
    expect(matching(/from ['"]node:|\brequire\(|\bBuffer\b|\bprocess\./, ['worker/pin.ts'])).toEqual([]);
    const pin = files.find((file) => file.name === 'worker/pin.ts')?.text ?? '';
    expect([...pin.matchAll(/from ['"](node:[a-z_]+)['"]/g)].map((match) => match[1])).toEqual(['node:crypto']);
    expect(/\brequire\(|\bBuffer\b|\bprocess\./.test(pin)).toBe(false);
  });

  it("loads the account library only in accounts.ts, and accounts.ts only from index.ts (the lead, 23 Nov 2026)", () => {
    expect(matching(/from ['"]better-auth/)).toEqual(['worker/accounts.ts']);
    expect(matching(/from ['"]\.{1,2}\/accounts\.ts['"]/)).toEqual(['worker/index.ts']);
    // A fresh clone's root npm test has no worker/node_modules: no unit test may load the library.
    const tests = (readdirSync(join(root, 'tests/unit'), { recursive: true }) as string[]).filter((name) => name.endsWith('.ts'));
    // An import or a dynamic import() of either, however the path is written; a mention in text isn't one.
    const LOADS = /(?:\bfrom|\bimport)\s*\(?\s*['"](?:[^'"]*\/worker\/(?:accounts|index)(?:\.ts)?|better-auth[^'"]*)['"]/;
    const loading = tests.filter((name) => LOADS.test(readFileSync(join(root, 'tests/unit', name), 'utf8')));
    expect(loading).toEqual([]);
  });

  it('makes a PatientScope only in access.ts (5.5)', () => {
    expect(matching(/\bas\s+PatientScope\b/, ['worker/access.ts'])).toEqual([]);
  });

  it('never changes audit rows, and deletes them only in the retention job (3.2, 3.4)', () => {
    // However the table is written: quoted, bracketed or with its schema (data-A12).
    expect(matching(/UPDATE\s+(?:["`\[]?main["`\]]?\.)?["`\[]?audit_log\b/i)).toEqual([]);
    expect(matching(/DELETE\s+FROM\s+(?:["`\[]?main["`\]]?\.)?["`\[]?audit_log\b/i)).toEqual(['worker/retention.ts']);
  });

  it("lists the audit actions as migration 0003's CHECK does", () => {
    const sql = readFileSync(join(root, 'migrations/0003_audit.sql'), 'utf8');
    const list = /action\s+TEXT NOT NULL CHECK \(action IN \(([^)]*)\)\)/.exec(sql)?.[1] ?? '';
    expect([...list.matchAll(/'([a-z_]+)'/g)].map((match) => match[1])).toEqual([...AUDIT_ACTIONS]);
  });
});
