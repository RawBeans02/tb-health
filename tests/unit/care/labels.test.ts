// The reviewed lists (worker/labels.ts) against the migrations' CHECKs, and the flag list kept on
// the server (MY-CARE-PLAN 2.4, 4.3).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CHECK_IN_HOWS, FEELINGS, FLAGGED, HOUSEHOLD_CHECKED, MISSED_REASONS, RESULT_KINDS, STAGES } from '../../../worker/labels.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const sql = (file: string) => readFileSync(join(root, 'migrations', file), 'utf8');
/** The values of a column's CHECK (... IN (...)), in order. */
const check = (file: string, column: string): string[] => {
  const match = new RegExp(`\\b${column}\\b[^,]*?CHECK \\(${column} IN \\(([^)]*)\\)\\)`).exec(sql(file));
  return [...(match?.[1] ?? '').matchAll(/'([a-z_]+)'/g)].map((m) => m[1] as string);
};

describe('the reviewed lists match their migrations', () => {
  it.each([
    ['stages', [...STAGES], check('0004_record.sql', 'stage')],
    ['result kinds', [...RESULT_KINDS], check('0004_record.sql', 'kind')],
    ['complaints', [...FEELINGS], check('0005_daily.sql', 'item')],
    ['missed-dose reasons', [...MISSED_REASONS], check('0005_daily.sql', 'reason')],
    ['household answers', [...HOUSEHOLD_CHECKED], check('0005_daily.sql', 'checked')],
    ['check-in ways', [...CHECK_IN_HOWS], check('0005_daily.sql', 'how')],
  ])('%s', (_, list, migration) => {
    expect(migration.length).toBeGreaterThan(0);
    expect(list).toEqual(migration);
  });

  it('flags only complaints on the list', () => {
    for (const item of FLAGGED) expect(FEELINGS).toContain(item);
  });
});

describe('the flag list stays on the server (plan 2.4)', () => {
  it('is imported by nothing in src/', () => {
    const files = (readdirSync(join(root, 'src'), { recursive: true }) as string[]).filter((name) => /\.(ts|tsx|astro|mjs|js)$/.test(name));
    const importing = files.filter((name) => /worker\/labels/.test(readFileSync(join(root, 'src', name), 'utf8')));
    expect(importing).toEqual([]);
  });
});
