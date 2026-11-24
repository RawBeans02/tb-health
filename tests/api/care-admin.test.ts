// scripts/care-admin.mjs against the real Worker on its local D1 (RUNBOOK 3, steps 10 and 11): the
// admin's first PIN by code, a tester on the allow-list and their sign-up, a health worker's
// invitation, the list and a verification. Each run logs in and out again, says no PIN or test
// code, and leaves the admin's actions in the audit log. Made-up numbers only.
import { execFileSync, spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { run, usageProblem } from '../../scripts/care-admin.mjs';
import { api, BASE, freshCode, PIN, rows, signupBody, TEST_CODE } from './helpers.ts';

const ADMIN = '+639000000201';
const TESTER = '+639000000202';
const WORKER = '+639000000203';
const FACILITY = 'sample-health-center-quezon-city';

/** A second admin, seeded as RUNBOOK 3.10 seeds the first: the seed script's SQL, run on the D1. */
function seedAdmin(): void {
  const sql = execFileSync(process.execPath, ['scripts/care-seed-admin.mjs', '--phone', ADMIN, '--name', 'Sample admin two', '--env', 'local'], { encoding: 'utf8' });
  const handle = new DatabaseSync(process.env.API_D1_FILE as string);
  try {
    handle.exec('PRAGMA busy_timeout = 5000');
    handle.exec(sql);
  } finally {
    handle.close();
  }
}

/** What the owner types at each prompt, in turn. */
const typed = (...answers: string[]) => {
  const queue = [...answers];
  return async () => {
    const next = queue.shift();
    if (next === undefined) throw new Error('asked once more than expected');
    return next;
  };
};

const idOf = (phone: string) => rows<{ id: string }>('SELECT id FROM "user" WHERE phoneNumber = ?', phone)[0]?.id ?? '';
const sessions = (phone: string) => rows<{ n: number }>('SELECT count(*) AS n FROM session WHERE userId = ?', idOf(phone))[0]?.n ?? 0;

describe('care-admin.mjs against the local Worker (RUNBOOK 3, steps 10 and 11)', () => {
  const said: string[] = [];
  const say = (line: string) => said.push(line);

  it("sets a seeded admin's first PIN with the test code, then the PIN logs in", async () => {
    seedAdmin();
    await run(BASE, ADMIN, 'first-pin', [], { ask: typed(TEST_CODE, PIN, PIN), say });
    const login = await api('POST', '/auth/login', { body: { phone: ADMIN, pin: PIN } });
    expect(login.status).toBe(200);
  });

  it('puts a made-up number on the allow-list, logs out again, and that tester can sign up', async () => {
    const before = sessions(ADMIN);
    await run(BASE, ADMIN, 'allow', [TESTER, 'tester 1'], { ask: typed(PIN), say });
    expect(sessions(ADMIN)).toBe(before);
    expect(rows('SELECT label FROM signup_allowlist WHERE phone_e164 = ?', TESTER)).toEqual([{ label: 'tester 1' }]);
    await freshCode(TESTER, 'signup');
    expect((await api('POST', '/auth/signup', { body: signupBody(TESTER) })).status).toBe(201);
  });

  it("makes a health worker's invitation, lists the worker unverified, verifies them, and lists them verified", async () => {
    await run(BASE, ADMIN, 'allow', [WORKER, 'tester 2'], { ask: typed(PIN), say });
    said.length = 0;
    await run(BASE, ADMIN, 'invite', [WORKER, FACILITY], { ask: typed(PIN), say });
    const code = /TBPH-[0-9A-Z]{4}-[0-9A-Z]{4}/.exec(said.join('\n'))?.[0];
    expect(code, 'the invitation code is printed for the owner to hand over').toBeDefined();
    await freshCode(WORKER, 'signup');
    const made = await api('POST', '/auth/signup', { body: signupBody(WORKER, { role: 'worker', invite_code: code, display_name: 'Sample record fixture worker two' }) });
    expect(made.status).toBe(201);
    const worker = idOf(WORKER);
    said.length = 0;
    await run(BASE, ADMIN, 'workers', [], { ask: typed(PIN), say });
    expect(said.find((line) => line.startsWith(worker))).toMatch(/ NOT verified /);
    await run(BASE, ADMIN, 'verify', [worker, "Called the facility's listed number"], { ask: typed(PIN), say });
    said.length = 0;
    await run(BASE, ADMIN, 'workers', [], { ask: typed(PIN), say });
    expect(said.find((line) => line.startsWith(worker))).toMatch(/^\S+ {2}verified /);
  });

  it("audits each task as the admin's, ends each session, and never says the PIN or the test code", () => {
    const actions = rows<{ action: string }>('SELECT action FROM audit_log WHERE actor_id = ? ORDER BY id', idOf(ADMIN)).map((row) => row.action);
    expect(actions).toEqual(expect.arrayContaining(['pin_reset', 'login', 'allowlist_changed', 'invite_issued', 'worker_verified', 'logout']));
    expect(actions.filter((action) => action === 'logout').length).toBe(actions.filter((action) => action === 'login').length - 1);
    for (const line of said) {
      expect(line).not.toContain(PIN);
      expect(line).not.toContain(TEST_CODE);
    }
  });

  it('refuses a wrong command line before asking for anything', () => {
    const site = 'https://tbph-care-alpha.sample-account.workers.dev';
    expect(usageProblem(site, ADMIN, 'workers', [])).toBeNull();
    expect(usageProblem(`${site}/`, ADMIN, 'workers', [])).toMatch(/address/);
    expect(usageProblem('http://tbph-care-alpha.sample-account.workers.dev', ADMIN, 'workers', [])).toMatch(/address/);
    expect(usageProblem(site, '09000000201', 'workers', [])).toMatch(/admin's number/);
    expect(usageProblem(site, ADMIN, 'delete', [])).toMatch(/one of/);
    expect(usageProblem(site, ADMIN, 'allow', [TESTER])).toMatch(/takes 2/);
    expect(usageProblem(site, ADMIN, 'allow', ['0917 123 4567', 'x'])).toMatch(/made-up/);
  });

  it('runs as a command: the PIN typed at its prompt, never on the command line or in what it prints', () => {
    const out = spawnSync(process.execPath, ['scripts/care-admin.mjs', BASE, ADMIN, 'workers'], { input: `${PIN}\n`, encoding: 'utf8', timeout: 30_000 });
    expect(out.status, out.stderr).toBe(0);
    expect(out.stdout).toContain(idOf(WORKER));
    expect(`${out.stdout}${out.stderr}`).not.toContain(PIN);
    const wrong = spawnSync(process.execPath, ['scripts/care-admin.mjs', BASE, ADMIN, 'workers'], { input: '000000\n', encoding: 'utf8', timeout: 30_000 });
    expect(wrong.status).toBe(1);
    expect(wrong.stderr).toMatch(/the admin's log-in: the API answered 401/);
  });
});
