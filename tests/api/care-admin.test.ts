// scripts/care-admin.mjs against the real Worker on its local D1 (RUNBOOK 3, steps 10 and 11):
// - the admin's first PIN by code;
// - a tester on the allow-list, and their sign-up;
// - a health worker's invitation, the list and a verification;
// - the review's additions (ca11f82): the wrong-PIN count and the code step at log-in (TB-R12),
//   a full code cap named at the first PIN (TB-R3), suspend, invitations, revoke and disallow
//   (TB-R13), and erase (TB-R14).
// Each run logs in and out again, says no PIN or test code, and leaves the admin's actions in the
// audit log. Made-up numbers only.
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { run, usageProblem } from '../../scripts/care-admin.mjs';
import { api, askCode, BASE, freshCode, login, OTHER_PIN, phoneKey, PIN, rows, signupBody, TEST_CODE, write, WRONG_PIN } from './helpers.ts';

const ADMIN = '+639000000201';
const TESTER = '+639000000202';
const WORKER = '+639000000203';
const INVITED = '+639000000204';
const NEW_ADMIN = '+639000000205';
const FACILITY = 'sample-health-center-quezon-city';

/**
 * A second admin, seeded as RUNBOOK 3.12 seeds the first: the seed script's SQL, run on the D1.
 * Returns the one-time setup secret it printed to stderr (review TB-R3).
 */
function seedAdmin(phone = ADMIN, name = 'Sample admin two'): string {
  const made = spawnSync(process.execPath, ['scripts/care-seed-admin.mjs', '--phone', phone, '--name', name, '--env', 'local'], { encoding: 'utf8' });
  if (made.status !== 0) throw new Error(`the seed: ${made.stderr}`);
  const handle = new DatabaseSync(process.env.API_D1_FILE as string);
  try {
    handle.exec('PRAGMA busy_timeout = 5000');
    handle.exec(made.stdout);
  } finally {
    handle.close();
  }
  const secret = /^ {2}setup secret: (\S+)$/m.exec(made.stderr)?.[1];
  if (!secret) throw new Error('the seed printed no setup secret');
  expect(made.stdout).not.toContain(secret);
  return secret;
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

  it("sets a seeded admin's first PIN with the seed's setup secret, then the PIN logs in", async () => {
    const secret = seedAdmin();
    await run(BASE, ADMIN, 'first-pin', [], { ask: typed(secret, PIN, PIN), say });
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
    // verify shows the name and facility, and verifies only on a yes (review TB-R9).
    said.length = 0;
    await expect(run(BASE, ADMIN, 'verify', [worker, "Called the facility's listed number"], { ask: typed(PIN, 'no'), say })).rejects.toThrow(/not confirmed/);
    expect(said).toContain(`${worker} is "Sample record fixture worker two" at ${FACILITY}, not verified yet.`);
    await run(BASE, ADMIN, 'verify', [worker, "Called the facility's listed number"], { ask: typed(PIN, 'yes'), say });
    expect(said).toContain(`${worker} is verified, as "Sample record fixture worker two".`);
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
    expect(usageProblem(site, ADMIN, 'suspend', [])).toMatch(/takes 1/);
    expect(usageProblem(site, ADMIN, 'suspend', ['../admin'])).toMatch(/the id/);
    expect(usageProblem(site, ADMIN, 'revoke', ['an id with spaces'])).toMatch(/the id/);
    expect(usageProblem(site, ADMIN, 'disallow', ['0917 123 4567'])).toMatch(/made-up/);
    expect(usageProblem(site, ADMIN, 'erase', [])).toMatch(/takes 1/);
    expect(usageProblem(site, ADMIN, 'erase', ['0917 123 4567'])).toMatch(/made-up/);
    expect(usageProblem(site, ADMIN, 'erase', [TESTER])).toBeNull();
    expect(usageProblem(site, ADMIN, 'invitations', [])).toBeNull();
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

  const guardRow = () => rows<{ wrong: number }>('SELECT wrong_since_login AS wrong FROM login_guards WHERE phone_hmac = ?', phoneKey(ADMIN));

  it('says how many wrong PINs were tried since the last log-in, and that log-in clears them (review TB-R12)', async () => {
    expect((await login(ADMIN, WRONG_PIN)).status).toBe(401);
    const tries = guardRow()[0]?.wrong ?? 0;
    expect(tries).toBeGreaterThan(0);
    said.length = 0;
    await run(BASE, ADMIN, 'workers', [], { ask: typed(PIN), say });
    expect(said.find((line) => line.startsWith(`${tries} wrong PIN`))).toBeDefined();
    expect(guardRow()).toEqual([]);
    said.length = 0;
    await run(BASE, ADMIN, 'workers', [], { ask: typed(PIN), say });
    expect(said.some((line) => /wrong PIN/.test(line))).toBe(false);
  });

  it('after a third lockout, asks for a log-in code and gets in with it, saying neither secret (review TB-R12)', async () => {
    write('INSERT OR REPLACE INTO login_guards (phone_hmac, failures, window_start, locked_until, lockouts, wrong_since_login) VALUES (?1, 0, ?2, NULL, 3, 15)', phoneKey(ADMIN), Date.now());
    write('DELETE FROM code_sends');
    said.length = 0;
    await run(BASE, ADMIN, 'workers', [], { ask: typed(PIN, TEST_CODE), say });
    expect(said.join('\n')).toMatch(/needs a code to log in/);
    expect(said.find((line) => line.startsWith('15 wrong PIN'))).toBeDefined();
    expect(guardRow()).toEqual([]);
    for (const line of said) {
      expect(line).not.toContain(PIN);
      expect(line).not.toContain(TEST_CODE);
    }
  });

  it("sets a seeded admin's first PIN only with its setup secret: never a code, once, and within the hour (review TB-R3)", async () => {
    const setupRows = () => rows('SELECT count(*) AS n FROM "verification" WHERE "identifier" = ?', `admin-setup-${NEW_ADMIN}`);
    let secret = seedAdmin(NEW_ADMIN, 'Sample admin three');
    // A reset code can't set an admin's PIN, even while it has none, and filling its code sends can't block the secret.
    await freshCode(NEW_ADMIN, 'reset');
    expect((await api('POST', '/auth/reset-pin', { body: { phone: NEW_ADMIN, code: TEST_CODE, pin: PIN } })).status).toBe(401);
    for (let i = 0; i < 3; i++) expect((await askCode(NEW_ADMIN, 'signup')).status).toBe(202);
    // A wrong secret is refused, and doesn't spend the right one.
    await expect(run(BASE, NEW_ADMIN, 'first-pin', [], { ask: typed('2222-2222-2222-2222-2222-2222-2222-2222', PIN, PIN), say })).rejects.toThrow(/setup secret is wrong/);
    expect(setupRows()).toEqual([{ n: 1 }]);
    await run(BASE, NEW_ADMIN, 'first-pin', [], { ask: typed(secret, PIN, PIN), say });
    expect((await login(NEW_ADMIN, PIN)).status).toBe(200);
    // Spent: the same secret can't set a PIN again.
    expect(setupRows()).toEqual([{ n: 0 }]);
    expect((await api('POST', '/auth/admin-setup', { body: { phone: NEW_ADMIN, secret, pin: OTHER_PIN } })).status).toBe(401);
    // A re-seed removes the PIN and makes a new secret, which stops working after its hour.
    secret = seedAdmin(NEW_ADMIN, 'Sample admin three');
    write('UPDATE "verification" SET "expiresAt" = ?1 WHERE "identifier" = ?2', new Date(Date.now() - 1000).toISOString(), `admin-setup-${NEW_ADMIN}`);
    await expect(run(BASE, NEW_ADMIN, 'first-pin', [], { ask: typed(secret, PIN, PIN), say })).rejects.toThrow(/more than an hour old/);
    expect((await login(NEW_ADMIN, PIN)).status).toBe(401);
  });

  it('suspends a health worker, lists and revokes an invitation, and takes a number off the allow-list (review TB-R13)', async () => {
    const worker = idOf(WORKER);
    expect(sessions(WORKER)).toBeGreaterThan(0);
    said.length = 0;
    await run(BASE, ADMIN, 'suspend', [worker], { ask: typed(PIN), say });
    expect(said).toContain(`${worker} is suspended, and their sessions have ended.`);
    expect(sessions(WORKER)).toBe(0);
    expect(rows("SELECT count(*) AS n FROM audit_log WHERE actor_id = ? AND action = 'worker_suspended'", idOf(ADMIN))).toEqual([{ n: 1 }]);

    write('DELETE FROM code_sends');
    await run(BASE, ADMIN, 'allow', [INVITED, 'tester 4'], { ask: typed(PIN), say });
    said.length = 0;
    await run(BASE, ADMIN, 'invite', [INVITED, FACILITY], { ask: typed(PIN), say });
    const code = /TBPH-[0-9A-Z]{4}-[0-9A-Z]{4}/.exec(said.join('\n'))?.[0];
    said.length = 0;
    await run(BASE, ADMIN, 'invitations', [], { ask: typed(PIN), say });
    const open = said.find((line) => line.includes(INVITED) && line.includes('  open  '));
    const id = open?.split('  ')[0] ?? '';
    expect(id).not.toBe('');
    await run(BASE, ADMIN, 'revoke', [id], { ask: typed(PIN), say });
    said.length = 0;
    await run(BASE, ADMIN, 'invitations', [], { ask: typed(PIN), say });
    expect(said.find((line) => line.startsWith(`${id}  revoked  `))).toBeDefined();
    await freshCode(INVITED, 'signup');
    const revoked = await api('POST', '/auth/signup', { body: signupBody(INVITED, { role: 'worker', invite_code: code, display_name: 'Sample record fixture worker four' }) });
    expect(revoked.status).toBe(422);

    said.length = 0;
    await run(BASE, ADMIN, 'disallow', [INVITED], { ask: typed(PIN), say });
    expect(said.join('\n')).toMatch(/off the allow-list/);
    await freshCode(INVITED, 'signup');
    const refused = await api('POST', '/auth/signup', { body: signupBody(INVITED) });
    expect(refused.status).toBe(401);
    for (const line of said) {
      expect(line).not.toContain(PIN);
      expect(line).not.toContain(TEST_CODE);
    }
  });

  it("shows the number, erases a tester's account only on a yes, and says no PIN or code (review TB-R14)", async () => {
    const id = idOf(TESTER);
    expect(id).not.toBe('');
    said.length = 0;
    await expect(run(BASE, ADMIN, 'erase', [TESTER], { ask: typed(PIN, 'no'), say })).rejects.toThrow(/not confirmed/);
    expect(said.find((line) => line.startsWith(`${TESTER}: its account will be erased`))).toBeDefined();
    expect(idOf(TESTER)).toBe(id);
    expect(rows("SELECT count(*) AS n FROM audit_log WHERE action = 'account_deleted' AND target = ?", `user:${id}`)).toEqual([{ n: 0 }]);
    await run(BASE, ADMIN, 'erase', [TESTER], { ask: typed(PIN, 'yes'), say });
    expect(said).toContain(`${TESTER}'s account (patient, ${id}) is erased: its sessions have ended, and its PIN no longer logs in. The allow-list is as it was: disallow takes the number off it.`);
    expect(idOf(TESTER)).toBe('');
    expect(rows("SELECT actor_role FROM audit_log WHERE action = 'account_deleted' AND target = ? AND actor_id = ?", `user:${id}`, idOf(ADMIN))).toEqual([{ actor_role: 'admin' }]);
    // Once more, and for an admin's number: refused, with the reason.
    await expect(run(BASE, ADMIN, 'erase', [TESTER], { ask: typed(PIN, 'yes'), say })).rejects.toThrow(/no account has the number/);
    await expect(run(BASE, ADMIN, 'erase', [ADMIN], { ask: typed(PIN, 'yes'), say })).rejects.toThrow(/an admin's number/);
    expect(idOf(ADMIN)).not.toBe('');
    for (const line of said) {
      expect(line).not.toContain(PIN);
      expect(line).not.toContain(TEST_CODE);
    }
  });
});
