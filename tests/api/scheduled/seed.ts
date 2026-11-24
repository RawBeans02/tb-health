// The retention job's seed for a running Worker (RUNBOOK 9.1; phase F's G6), and what the job
// must keep and delete, as tests/unit/care/retention.test.ts has it for retention.ts on its own.
// The job runs on the Worker's clock (Date.now()), so the seed is written from this one: for each
// period, rows an hour past its boundary and rows an hour inside it. The minutes between this seed
// and the job's run can't change the outcome. Written into the Worker's own local D1 from outside,
// before the job runs, as helpers.ts's write() does. Made-up data only (+639000NNNNNN numbers).
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { RETENTION } from '../../../worker/retention.ts';
import { person, seedPatient, seedWorker, type Seeded } from '../../unit/care/seed-all.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const need = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is unset: run these tests with tests/api/run.sh`);
  return value;
};

export const BASE = need('API_BASE');
export const D1_FILE = need('API_D1_FILE');
export const LOG_FILE = need('API_LOG');

/** A number's HMAC as the Worker keys its guards and codes on it, with the key run.sh gave it. */
const CODE_HMAC_KEY = /^CODE_HMAC_KEY=(.+)$/m.exec(readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8'))?.[1] ?? '';
export const phoneKey = (phone: string): string => createHmac('sha256', CODE_HMAC_KEY).update(`phone:${phone}`).digest('base64url');
/** A person from seed-all.ts, keyed as the Worker keys them, so a deletion by number finds their rows. */
const keyed = (mark: string, n: number): Seeded => {
  const who = person(mark, n);
  return { ...who, key: phoneKey(who.phone) };
};

export const admin = keyed('ga', 1);
export const worker = keyed('gw', 2);
/** Unused an hour past the inactive period, no live share: the job deletes the account. */
export const gone = keyed('gp1', 3);
/** Unused an hour short of the period: kept. */
export const kept = keyed('gp2', 4);
/** Unused far longer, but shared with a health worker: kept (EQ2). */
export const shared = keyed('gp3', 5);
/** Signed up just now: everything of theirs is inside every period. */
export const fresh = keyed('gp4', 6);
/** Sign-ups that never made a profile, an hour past and an hour short of their period. */
export const unfinished = { past: { id: 'gu-past', phone: '+639000000071' }, inside: { id: 'gu-inside', phone: '+639000000072' } } as const;

export function writable(): DatabaseSync {
  const raw = new DatabaseSync(D1_FILE);
  raw.exec('PRAGMA busy_timeout = 5000');
  return raw;
}

type Row = Record<string, string | number | null>;
const insert = (raw: DatabaseSync, table: string, row: Row): void => {
  const columns = Object.keys(row);
  raw.prepare(`INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`).run(...Object.values(row));
};
const iso = (ms: number) => new Date(ms).toISOString();

/** Writes the seed, in one transaction, with `now` from this clock. */
export function seed(now = Date.now()): void {
  const raw = writable();
  const past = (ms: number) => now - ms - HOUR;
  const inside = (ms: number) => now - ms + HOUR;
  raw.exec('BEGIN IMMEDIATE');
  try {
    seedWorker(raw, worker, admin, now - 800 * DAY);
    seedPatient(raw, gone, worker, past(RETENTION.inactiveMs));
    seedPatient(raw, kept, worker, inside(RETENTION.inactiveMs));
    seedPatient(raw, shared, worker, now - 800 * DAY);
    seedPatient(raw, fresh, worker, now);
    raw.prepare('UPDATE shares SET revoked_at = ?1 WHERE patient_id IN (?2, ?3)').run(now - 100 * DAY, gone.userId, kept.userId);
    // Rows that go only because the account goes: recent, and found by the number's HMAC or the number.
    raw.prepare('UPDATE login_guards SET last_try_at = ?1, window_start = ?1 WHERE phone_hmac = ?2').run(now, gone.key);
    raw.prepare('UPDATE invitations SET expires_at = ?1 WHERE phone_e164 = ?2').run(now + 7 * DAY, gone.phone);
    // The newcomer's codes and verifications last five minutes in seed-all.ts: an hour here, as every margin.
    raw.prepare('UPDATE codes SET expires_at = ?1 WHERE phone_hmac = ?2').run(now + HOUR, fresh.key);
    raw.prepare('UPDATE "verification" SET "expiresAt" = ?1 WHERE "identifier" LIKE ?2').run(iso(now + HOUR), `%${fresh.phone}`);
    // Sessions, the library's verifications and sign-in codes: gone once expired.
    insert(raw, 'session', { id: 'b-session-past', expiresAt: iso(now - HOUR), token: 'b-token-past', createdAt: iso(now - DAY), updatedAt: iso(now - DAY), userId: admin.userId });
    insert(raw, 'session', { id: 'b-session-inside', expiresAt: iso(now + HOUR), token: 'b-token-inside', createdAt: iso(now - DAY), updatedAt: iso(now - DAY), userId: admin.userId });
    insert(raw, 'verification', { id: 'b-verification-past', identifier: 'b-identifier-past', value: 'made-up', expiresAt: iso(now - HOUR), createdAt: iso(now - DAY), updatedAt: iso(now - DAY) });
    insert(raw, 'verification', { id: 'b-verification-inside', identifier: 'b-identifier-inside', value: 'made-up', expiresAt: iso(now + HOUR), createdAt: iso(now - DAY), updatedAt: iso(now - DAY) });
    insert(raw, 'codes', { phone_hmac: 'b-codes-past', purpose: 'login', code_hmac: 'made-up', expires_at: now - HOUR, attempts: 0 });
    insert(raw, 'codes', { phone_hmac: 'b-codes-inside', purpose: 'login', code_hmac: 'made-up', expires_at: now + HOUR, attempts: 0 });
    // Code sends: the caps look back a day; kept two.
    insert(raw, 'code_sends', { phone_hmac: 'b-sends-past', purpose: 'login', sent_at: past(RETENTION.codeSendMs) });
    insert(raw, 'code_sends', { phone_hmac: 'b-sends-inside', purpose: 'login', sent_at: inside(RETENTION.codeSendMs) });
    // Sign-in guards: from the last counted try, once unlocked; a row from before 0007 counts from its window.
    insert(raw, 'login_guards', { phone_hmac: 'b-guard-past', failures: 1, window_start: past(RETENTION.guardMs), lockouts: 0, wrong_since_login: 1, last_try_at: past(RETENTION.guardMs) });
    insert(raw, 'login_guards', { phone_hmac: 'b-guard-inside', failures: 1, window_start: inside(RETENTION.guardMs), lockouts: 0, wrong_since_login: 1, last_try_at: inside(RETENTION.guardMs) });
    insert(raw, 'login_guards', { phone_hmac: 'b-guard-locked', failures: 5, window_start: past(RETENTION.guardMs), locked_until: now + HOUR, lockouts: 3, wrong_since_login: 5, last_try_at: past(RETENTION.guardMs) });
    insert(raw, 'login_guards', { phone_hmac: 'b-guard-legacy', failures: 1, window_start: past(RETENTION.guardMs), lockouts: 0, wrong_since_login: 1, last_try_at: null });
    // Share tries: a day after their hour, once unlocked. One row per account.
    raw.prepare('UPDATE share_tries SET hour_start = ?1 WHERE user_id = ?2').run(past(RETENTION.shareTryMs), admin.userId);
    raw.prepare('UPDATE share_tries SET hour_start = ?1 WHERE user_id = ?2').run(inside(RETENTION.shareTryMs), worker.userId);
    raw.prepare('UPDATE share_tries SET hour_start = ?1, locked_until = ?2 WHERE user_id = ?3').run(past(RETENTION.shareTryMs), now + HOUR, shared.userId);
    // A patient's one-time codes: a day after use, or after running out.
    insert(raw, 'patient_codes', { code_hash: 'b-pcode-expired-past', patient_id: shared.userId, created_at: past(RETENTION.patientCodeMs) - HOUR, expires_at: past(RETENTION.patientCodeMs) });
    insert(raw, 'patient_codes', { code_hash: 'b-pcode-expired-inside', patient_id: shared.userId, created_at: inside(RETENTION.patientCodeMs) - HOUR, expires_at: inside(RETENTION.patientCodeMs) });
    insert(raw, 'patient_codes', { code_hash: 'b-pcode-used-past', patient_id: shared.userId, created_at: past(RETENTION.patientCodeMs) - HOUR, expires_at: now + HOUR, used_at: past(RETENTION.patientCodeMs), used_by: worker.userId });
    // Invitations: from their use, revoking or expiry, whichever comes first in that order.
    const invitation = (id: string, n: number, times: Row) =>
      insert(raw, 'invitations', { id, code_hash: `${id}-hmac`, phone_e164: `+6390000000${n}`, facility_id: 'sample-facility', created_by: admin.userId, created_at: now - 100 * DAY, expires_at: now + 7 * DAY, ...times });
    invitation('b-inv-used-past', 81, { used_at: past(RETENTION.invitationMs), used_by: worker.userId });
    invitation('b-inv-used-inside', 82, { used_at: inside(RETENTION.invitationMs), used_by: worker.userId });
    invitation('b-inv-revoked-past', 83, { revoked_at: past(RETENTION.invitationMs) });
    invitation('b-inv-revoked-inside', 84, { revoked_at: inside(RETENTION.invitationMs) });
    invitation('b-inv-expired-past', 85, { expires_at: past(RETENTION.invitationMs) });
    invitation('b-inv-expired-inside', 86, { expires_at: inside(RETENTION.invitationMs) });
    // Audit rows: a fixed period.
    insert(raw, 'audit_log', { at: past(RETENTION.auditMs), actor_id: admin.userId, actor_role: 'admin', action: 'login', target: 'b:audit-past' });
    insert(raw, 'audit_log', { at: inside(RETENTION.auditMs), actor_id: admin.userId, actor_role: 'admin', action: 'login', target: 'b:audit-inside' });
    // Sign-ups that never made a profile, each with a recent guard and invitation for its number.
    for (const [which, made] of [
      ['past', past(RETENTION.unfinishedMs)],
      ['inside', inside(RETENTION.unfinishedMs)],
    ] as const) {
      const who = unfinished[which];
      insert(raw, 'user', { id: who.id, name: 'account', email: `${who.id}@users.invalid`, emailVerified: 0, createdAt: iso(made), updatedAt: iso(made), phoneNumber: who.phone, phoneNumberVerified: 1 });
      insert(raw, 'account', { id: `${who.id}-account`, accountId: who.id, providerId: 'credential', userId: who.id, password: 'made-up-pin-hash', createdAt: iso(made), updatedAt: iso(made) });
      insert(raw, 'login_guards', { phone_hmac: phoneKey(who.phone), failures: 1, window_start: now, lockouts: 0, wrong_since_login: 1, last_try_at: now });
      insert(raw, 'invitations', { id: `${who.id}-invitation`, code_hash: `${who.id}-invite-hmac`, phone_e164: who.phone, facility_id: 'sample-facility', created_at: now, expires_at: now + 7 * DAY });
    }
    raw.exec('COMMIT');
  } catch (error) {
    raw.exec('ROLLBACK');
    throw error;
  } finally {
    raw.close();
  }
}

/** The Worker's error lines for the scheduled run, from its log (log.ts writes one JSON line per error). */
export function retentionLines(): { route: string; status: number; code: string; request_id: string }[] {
  return [...readFileSync(LOG_FILE, 'utf8').matchAll(/\{"route":"[a-z_]+","status":\d+,"code":"[a-z_]+","request_id":"[0-9a-f-]+"\}/g)]
    .map((match) => JSON.parse(match[0]) as { route: string; status: number; code: string; request_id: string })
    .filter((line) => line.route === 'retention');
}

/** Runs the scheduled handler as the cron would, through Wrangler's --test-scheduled route. */
export async function runJob(): Promise<Response> {
  return fetch(`${BASE}/__scheduled?cron=0+18+*+*+*`, { signal: AbortSignal.timeout(30_000) });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Waits for the run's lines in the log: Wrangler writes the Worker's lines a moment after the
 * answer. First its own line for the /__scheduled request (up to 10 s), then a moment more.
 */
export async function settle(): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (!/GET \/__scheduled/.test(readFileSync(LOG_FILE, 'utf8')) && Date.now() < deadline) await sleep(200);
  await sleep(1_500);
}
