// Every table in the schema, seeded for two patients and the health worker they share with, so the
// deletion and export tests can list the tables from the schema and find none forgotten
// (MY-CARE-PLAN T15). Each person's rows carry their own marker in their ids, so a test can find
// every row that is theirs, even in a table that points at them only through another row.
// Made-up data only: numbers in the +63900000000n pattern, "Sample" names.
import type { DatabaseSync } from 'node:sqlite';

export interface Seeded {
  /** The marker in every id of this person's rows (and their user id). */
  mark: string;
  userId: string;
  phone: string;
  /** The number's HMAC as the guards and codes store it (made up here). */
  key: string;
}

type Row = Record<string, string | number | null>;

const insert = (raw: DatabaseSync, table: string, row: Row): void => {
  const columns = Object.keys(row);
  raw
    .prepare(`INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
    .run(...Object.values(row));
};

/** Every table the migrations made, by name (SQLite's own and D1's bookkeeping left out). */
export function tableNames(raw: DatabaseSync): string[] {
  return (raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'd1_%' AND name NOT LIKE '_cf_%' ORDER BY name").all() as { name: string }[]).map(
    (row) => row.name,
  );
}

/** The rows of `table` holding any of `values` anywhere in them. */
export function rowsWith(raw: DatabaseSync, table: string, values: readonly string[]): Row[] {
  return (raw.prepare(`SELECT * FROM "${table}"`).all() as Row[]).filter((row) => values.some((value) => JSON.stringify(row).includes(value)));
}

export const person = (mark: string, n: number): Seeded => ({ mark, userId: `${mark}-user`, phone: `+63900000000${n}`, key: `${mark}-made-up-phone-hmac` });

const iso = (ms: number) => new Date(ms).toISOString();

/** A display name that carries the person's marker, so a test can find where it was copied. */
export const nameOf = (who: Seeded, role: string): string => `Sample ${role} ${who.mark}`;

/** The library's rows (0001) and a profile with its consent, for anyone. */
function account(raw: DatabaseSync, who: Seeded, role: 'patient' | 'worker' | 'admin', now: number): void {
  insert(raw, 'user', { id: who.userId, name: 'account', email: `${who.mark}-random@users.invalid`, emailVerified: 0, createdAt: iso(now), updatedAt: iso(now), phoneNumber: who.phone, phoneNumberVerified: 1 });
  insert(raw, 'account', { id: `${who.mark}-account`, accountId: who.userId, providerId: 'credential', userId: who.userId, password: 'made-up-pin-hash', createdAt: iso(now), updatedAt: iso(now) });
  insert(raw, 'session', { id: `${who.mark}-session`, expiresAt: iso(now + 86_400_000), token: `${who.mark}-token`, createdAt: iso(now), updatedAt: iso(now), userId: who.userId });
  // The library's phone plugin names its rows phone-number-otp-<number> and phone-number-reset-<number>.
  insert(raw, 'verification', { id: `${who.mark}-verification-otp`, identifier: `phone-number-otp-${who.phone}`, value: 'made-up', expiresAt: iso(now + 300_000), createdAt: iso(now), updatedAt: iso(now) });
  insert(raw, 'verification', { id: `${who.mark}-verification-reset`, identifier: `phone-number-reset-${who.phone}`, value: 'made-up', expiresAt: iso(now + 300_000), createdAt: iso(now), updatedAt: iso(now) });
  insert(raw, 'profiles', { user_id: who.userId, role, display_name: nameOf(who, role), lang: 'en', adult_confirmed_at: now, created_at: now, updated_at: now, last_seen_at: now });
  insert(raw, 'consents', { id: `${who.mark}-consent`, user_id: who.userId, kind: 'health_records', notice_version: 'care-draft-1', lang: 'en', agreed_at: now });
  insert(raw, 'signup_allowlist', { phone_e164: who.phone, label: 'tester', added_at: now });
  insert(raw, 'login_guards', { phone_hmac: who.key, failures: 1, window_start: now, lockouts: 0, wrong_since_login: 1, last_try_at: now });
  insert(raw, 'code_sends', { phone_hmac: who.key, purpose: 'login', sent_at: now });
  insert(raw, 'codes', { phone_hmac: who.key, purpose: 'login', code_hmac: `${who.mark}-code-hmac`, expires_at: now + 300_000, attempts: 0 });
  insert(raw, 'share_tries', { user_id: who.userId, hour_start: now, tries: 1, failures: 0 });
  insert(raw, 'audit_log', { at: now, actor_id: who.userId, actor_role: role, patient_id: role === 'patient' ? who.userId : null, action: 'login', target: `profiles:${who.userId}` });
}

/** The health worker `w` with their invitation (made by `admin`), and the admin themself. */
export function seedWorker(raw: DatabaseSync, w: Seeded, admin: Seeded, now: number): void {
  account(raw, admin, 'admin', now);
  account(raw, w, 'worker', now);
  insert(raw, 'workers', { user_id: w.userId, facility_id: 'sample-facility', share_code: `${w.mark}-SHARECODE`, verified_by: admin.userId, verified_at: now, created_at: now });
  insert(raw, 'invitations', { id: `${w.mark}-invitation`, code_hash: `${w.mark}-invite-hmac`, phone_e164: w.phone, facility_id: 'sample-facility', created_by: admin.userId, created_at: now, expires_at: now + 1, used_by: w.userId, used_at: now });
}

/** A patient `p` with a row in every record table, sharing with the worker `w`, who wrote some of them. */
export function seedPatient(raw: DatabaseSync, p: Seeded, w: Seeded, now: number): void {
  const m = p.mark;
  account(raw, p, 'patient', now);
  // An invitation for a patient's number is odd, but the deletion must still find it by number.
  insert(raw, 'invitations', { id: `${m}-invitation`, code_hash: `${m}-invite-hmac`, phone_e164: p.phone, facility_id: 'sample-facility', created_by: null, created_at: now, expires_at: now + 1 });
  insert(raw, 'patients', { user_id: p.userId, treatment_start_on: '2026-11-01', planned_months: 6, next_visit_on: '2026-12-01', next_visit_place: 'Sample clinic', reminder_on: 1, reminder_time: '08:00', updated_at: now });
  insert(raw, 'stage_changes', { id: `${m}-stage`, patient_id: p.userId, stage: 'intensive', effective_on: '2026-11-01', set_by: w.userId, set_by_role: 'worker', created_at: now });
  insert(raw, 'medicines', { id: `${m}-medicine`, patient_id: p.userId, name: 'Sample medicine', amount: '1 tablet', starts_on: '2026-11-01', entered_by: w.userId, entered_by_role: 'worker', created_at: now });
  insert(raw, 'medicine_times', { id: `${m}-time`, medicine_id: `${m}-medicine`, time_of_day: '08:00' });
  insert(raw, 'doses', { id: `${m}-dose`, patient_id: p.userId, medicine_time_id: `${m}-time`, dose_on: '2026-11-02', taken_at: now });
  // A health worker's note carries their name, as POST /worker/patients/{pid}/notes writes it (review TB-R19).
  insert(raw, 'consultations', { id: `${m}-consultation`, patient_id: p.userId, seen_on: '2026-11-01', seen_by: nameOf(w, 'worker'), notes: 'Sample note', author_id: w.userId, author_role: 'worker', created_at: now });
  insert(raw, 'results', { id: `${m}-result`, patient_id: p.userId, result_on: '2026-11-01', kind: 'smear', text: 'Sample result', author_id: p.userId, author_role: 'patient', created_at: now });
  insert(raw, 'feelings', { id: `${m}-feeling`, patient_id: p.userId, feel_on: '2026-11-02', recorded_at: now, note: 'Sample', list_version: 'sample-list' });
  insert(raw, 'feeling_items', { feeling_id: `${m}-feeling`, item: 'fine' });
  insert(raw, 'missed_reasons', { id: `${m}-missed`, patient_id: p.userId, missed_on: '2026-11-03', reason: 'forgot', recorded_at: now });
  insert(raw, 'weights', { id: `${m}-weight`, patient_id: p.userId, weighed_on: '2026-11-02', kg_tenths: 550, recorded_at: now, entered_by_role: 'patient' });
  insert(raw, 'questions', { id: `${m}-question`, patient_id: p.userId, text: 'Sample question?', asked_at: now, answer: 'Sample answer.', answered_by: w.userId, answered_by_name: nameOf(w, 'worker'), answered_at: now });
  insert(raw, 'households', { patient_id: p.userId, total: 3, under_5: 1, checked: 'some', updated_at: now });
  insert(raw, 'check_ins', { id: `${m}-checkin`, patient_id: p.userId, worker_id: w.userId, worker_name: nameOf(w, 'worker'), how: 'call', agreed: 'Sample plan', contacted_at: now, logged_at: now });
  insert(raw, 'shares', { id: `${m}-share`, patient_id: p.userId, worker_id: w.userId, created_via: 'worker_code', created_at: now });
  insert(raw, 'patient_codes', { code_hash: `${m}-patient-code-hmac`, patient_id: p.userId, created_at: now, expires_at: now + 600_000, used_at: now, used_by: w.userId });
  insert(raw, 'audit_log', { at: now, actor_id: w.userId, actor_role: 'worker', patient_id: p.userId, action: 'record_viewed', target: `patients:${p.userId}` });
}
