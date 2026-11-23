// The export (MY-CARE-PLAN 5.3 and T15, access and portability; phase E): one JSON file, a commonly
// used format (RA 10173, section 18), of everything held about the caller. For a patient, every
// record table; for a health worker, their profile, shares and the entries they wrote, as ids and
// dates; for an admin, their profile. A patient's holds what their own app shows, as stored, with
// times as ISO 8601 UTC (5.1):
// - nothing about other patients;
// - for the people who wrote in the record, only the role and the name the record shows, never
//   their account id;
// - never a hash, a token, a PIN or a code.
// Every table in the schema is listed below, as exported or left out with the reason, and a test
// holds the lists to the schema, so a table added later can't be forgotten.
import type { Db } from './d1.ts';

/** The tables the export reads, and where each one goes in the file. */
export const EXPORTED: Record<string, string> = {
  user: 'account: the phone number',
  profiles: 'account',
  consents: 'consents',
  patients: 'record.treatment',
  stage_changes: 'record.stage_changes',
  medicines: 'record.medicines',
  medicine_times: 'record.medicines[].times, and each dose',
  doses: 'record.doses',
  consultations: 'record.consultations',
  results: 'record.results',
  feelings: 'record.feelings',
  feeling_items: 'record.feelings[].items',
  missed_reasons: 'record.missed_reasons',
  weights: 'record.weights',
  questions: 'record.questions',
  households: 'record.household',
  check_ins: 'record.check_ins',
  shares: 'sharing.shares, with what the sharing card shows of each health worker',
  patient_codes: 'sharing.codes: when each was made, ran out and was used, never the code',
  workers: "worker: a health worker's own status, in their export; a patient's holds the sharing card's name and place",
};

/** The tables the export leaves out, and why. */
export const LEFT_OUT: Record<string, string> = {
  session: "the library's sessions: tokens (no IP or browser is kept)",
  account: "the library's account row: the PIN's hash",
  verification: "the library's codes in flight",
  codes: 'one-time codes, as hashes',
  code_sends: "the number's hash and when codes were sent, for the SMS caps",
  login_guards: "the lockout: the number's hash and counts",
  share_tries: 'a limit on redeeming codes',

  invitations: "health workers' invitations",
  signup_allowlist: "the alpha's list of made-up numbers",
  audit_log: 'kept by the system; a request for it goes to the DPO (MY-CARE-PLAN T15)',
};

/**
 * For each exported table, the columns the file leaves out or gives under another name, and why.
 * Every other column is in the file under its own name: a test holds this to the schema, so a
 * column added later can't be forgotten either.
 */
export const COLUMNS_NOT_AS_STORED: Record<string, Record<string, string>> = {
  user: {
    id: 'given as account.id',
    name: "the library's placeholder; the name is profiles.display_name",
    email: 'a random placeholder (accounts.ts)',
    emailVerified: 'never used',
    image: 'never used',
    createdAt: 'the same moment as profiles.created_at',
    updatedAt: "the library's own bookkeeping",
    phoneNumber: 'given as account.phone_number',
    phoneNumberVerified: 'always true: sign-up checks the number',
  },
  profiles: { user_id: 'given as account.id' },
  consents: { user_id: 'the account itself' },
  patients: { user_id: 'the account itself' },
  stage_changes: { patient_id: 'the account itself', set_by: "another person's account id; set_by_role says who" },
  medicines: { patient_id: 'the account itself', entered_by: "another person's account id", ended_by: "another person's account id" },
  medicine_times: { id: "an inner key; each time sits in its medicine's times", medicine_id: 'the medicine it sits in', time_of_day: "given in its medicine's times" },
  doses: { patient_id: 'the account itself', medicine_time_id: 'given as the medicine_id and time_of_day' },
  consultations: { patient_id: 'the account itself', author_id: "another person's account id", retracted_by: "another person's account id" },
  results: { patient_id: 'the account itself', author_id: "another person's account id", retracted_by: "another person's account id" },
  feelings: { patient_id: 'the account itself' },
  feeling_items: { feeling_id: 'the feeling it sits in', item: "given in its feeling's items" },
  missed_reasons: { patient_id: 'the account itself' },
  weights: { patient_id: 'the account itself', kg_tenths: 'given as kg' },
  questions: { patient_id: 'the account itself', answered_by: "another person's account id" },
  households: { patient_id: 'the account itself' },
  check_ins: { patient_id: 'the account itself', worker_id: "another person's account id" },
  shares: { patient_id: 'the account itself', worker_id: "given as the health worker's name and place", revoked_by: "another person's account id" },
  patient_codes: { code_hash: 'the code, as a hash: codes never go in a file', patient_id: 'the account itself', used_by: "another person's account id" },
  workers: { user_id: 'the account itself', share_code: 'their code: codes never go in a file', verified_by: "the admin's account id" },
};

type Row = Record<string, unknown>;

/** Integer times (milliseconds) as ISO 8601 UTC; null stays null. */
const iso = (value: unknown): string | null => (typeof value === 'number' ? new Date(value).toISOString() : null);

/** The same row with its time columns as ISO text. */
const times = (row: Row, columns: readonly string[]): Row => {
  const out = { ...row };
  for (const column of columns) out[column] = iso(row[column]);
  return out;
};

export interface MyCareExport {
  format: 'tb-ph-my-care';
  version: 1;
  exported_at: string;
  account: Row;
  consents: Row[];
  record: Record<string, unknown>;
  sharing: { shares: Row[]; codes: Row[] };
}

/** Every row of the patient `userId`'s account and record, read in one batch (one snapshot). */
export async function exportRecord(db: Db, userId: string, now: number): Promise<MyCareExport> {
  const q = (sql: string) => db.prepare(sql).bind(userId);
  const results = await db.batch([
    q(`SELECT p.user_id AS id, p.role, p.display_name, p.lang, u."phoneNumber" AS phone_number,
              p.adult_confirmed_at, p.created_at, p.updated_at, p.last_seen_at
       FROM profiles p JOIN "user" u ON u.id = p.user_id WHERE p.user_id = ?1`),
    q('SELECT id, kind, notice_version, lang, agreed_at, withdrawn_at FROM consents WHERE user_id = ?1 ORDER BY agreed_at'),
    q(`SELECT treatment_start_on, planned_months, next_visit_on, next_visit_place, next_visit_place_id,
              reminder_on, reminder_time, updated_at FROM patients WHERE user_id = ?1`),
    q('SELECT id, stage, effective_on, set_by_role, created_at FROM stage_changes WHERE patient_id = ?1 ORDER BY effective_on, created_at'),
    q(`SELECT id, name, amount, note, starts_on, ends_on, entered_by_role, created_at, ended_at
       FROM medicines WHERE patient_id = ?1 ORDER BY starts_on, created_at`),
    q(`SELECT t.id, t.medicine_id, t.time_of_day FROM medicine_times t JOIN medicines m ON m.id = t.medicine_id
       WHERE m.patient_id = ?1 ORDER BY t.time_of_day`),
    q(`SELECT d.id, t.medicine_id, t.time_of_day, d.dose_on, d.taken_at, d.undone_at
       FROM doses d JOIN medicine_times t ON t.id = d.medicine_time_id WHERE d.patient_id = ?1 ORDER BY d.dose_on, t.time_of_day`),
    q(`SELECT id, seen_on, place, seen_by, notes, next_visit_on, author_role, created_at, retracted_at
       FROM consultations WHERE patient_id = ?1 ORDER BY seen_on, created_at`),
    q('SELECT id, result_on, kind, text, author_role, created_at, retracted_at FROM results WHERE patient_id = ?1 ORDER BY result_on, created_at'),
    q('SELECT id, feel_on, recorded_at, note, list_version, superseded_at FROM feelings WHERE patient_id = ?1 ORDER BY feel_on, recorded_at'),
    q(`SELECT i.feeling_id, i.item FROM feeling_items i JOIN feelings f ON f.id = i.feeling_id
       WHERE f.patient_id = ?1 ORDER BY i.item`),
    q('SELECT id, missed_on, reason, recorded_at, superseded_at FROM missed_reasons WHERE patient_id = ?1 ORDER BY missed_on, recorded_at'),
    q('SELECT id, weighed_on, kg_tenths, entered_by_role, recorded_at, superseded_at FROM weights WHERE patient_id = ?1 ORDER BY weighed_on, recorded_at'),
    q('SELECT id, text, asked_at, answer, answered_by_name, answered_at, retracted_at FROM questions WHERE patient_id = ?1 ORDER BY asked_at'),
    q('SELECT total, under_5, checked, updated_at FROM households WHERE patient_id = ?1'),
    q('SELECT id, worker_name, how, agreed, contacted_at, logged_at FROM check_ins WHERE patient_id = ?1 ORDER BY contacted_at'),
    q(`SELECT s.id, p.display_name AS worker_name, w.facility_id AS worker_facility_id, s.created_via, s.created_at, s.revoked_at
       FROM shares s JOIN workers w ON w.user_id = s.worker_id JOIN profiles p ON p.user_id = s.worker_id
       WHERE s.patient_id = ?1 ORDER BY s.created_at`),
    q('SELECT created_at, expires_at, used_at FROM patient_codes WHERE patient_id = ?1 ORDER BY created_at'),
  ]);
  const rows = (i: number) => (results[i]?.results ?? []) as Row[];
  const account = rows(0)[0] ?? {};
  const medicineTimes = rows(5);
  const feelingItems = rows(10);
  const treatment = rows(2)[0];
  const household = rows(14)[0];
  return {
    format: 'tb-ph-my-care',
    version: 1,
    exported_at: new Date(now).toISOString(),
    account: times(account, ['adult_confirmed_at', 'created_at', 'updated_at', 'last_seen_at']),
    consents: rows(1).map((row) => times(row, ['agreed_at', 'withdrawn_at'])),
    record: {
      treatment: treatment ? { ...times(treatment, ['updated_at']), reminder_on: treatment['reminder_on'] === 1 } : null,
      stage_changes: rows(3).map((row) => times(row, ['created_at'])),
      medicines: rows(4).map((row) => ({
        ...times(row, ['created_at', 'ended_at']),
        times: medicineTimes.filter((time) => time['medicine_id'] === row['id']).map((time) => time['time_of_day']),
      })),
      doses: rows(6).map((row) => times(row, ['taken_at', 'undone_at'])),
      consultations: rows(7).map((row) => times(row, ['created_at', 'retracted_at'])),
      results: rows(8).map((row) => times(row, ['created_at', 'retracted_at'])),
      feelings: rows(9).map((row) => ({
        ...times(row, ['recorded_at', 'superseded_at']),
        items: feelingItems.filter((item) => item['feeling_id'] === row['id']).map((item) => item['item']),
      })),
      missed_reasons: rows(11).map((row) => times(row, ['recorded_at', 'superseded_at'])),
      weights: rows(12).map(({ kg_tenths, ...row }) => ({ ...times(row, ['recorded_at', 'superseded_at']), kg: typeof kg_tenths === 'number' ? kg_tenths / 10 : null })),
      questions: rows(13).map((row) => times(row, ['asked_at', 'answered_at', 'retracted_at'])),
      household: household ? times(household, ['updated_at']) : null,
      check_ins: rows(15).map((row) => times(row, ['contacted_at', 'logged_at'])),
    },
    sharing: {
      shares: rows(16).map((row) => times(row, ['created_at', 'revoked_at'])),
      codes: rows(17).map((row) => times(row, ['created_at', 'expires_at', 'used_at'])),
    },
  };
}

/** What every export starts with: the account and the consents, for anyone. */
async function accountOf(db: Db, userId: string): Promise<{ account: Row; consents: Row[] }> {
  const [account, consents] = await db.batch([
    db
      .prepare(
        `SELECT p.user_id AS id, p.role, p.display_name, p.lang, u."phoneNumber" AS phone_number,
                p.adult_confirmed_at, p.created_at, p.updated_at, p.last_seen_at
         FROM profiles p JOIN "user" u ON u.id = p.user_id WHERE p.user_id = ?1`,
      )
      .bind(userId),
    db.prepare('SELECT id, kind, notice_version, lang, agreed_at, withdrawn_at FROM consents WHERE user_id = ?1 ORDER BY agreed_at').bind(userId),
  ]);
  return {
    account: times(((account?.results ?? []) as Row[])[0] ?? {}, ['adult_confirmed_at', 'created_at', 'updated_at', 'last_seen_at']),
    consents: ((consents?.results ?? []) as Row[]).map((row) => times(row, ['agreed_at', 'withdrawn_at'])),
  };
}

export interface StaffExport {
  format: 'tb-ph-my-care';
  version: 1;
  exported_at: string;
  account: Row;
  consents: Row[];
  /** Health workers only: their status, the shares they hold and the entries they wrote. */
  worker?: { status: Row | null; shares: Row[]; entries: Row[] };
}

/**
 * A health worker's export (5.3): their profile, their shares and the entries they wrote, as ids
 * and dates. The entries' content is the patients' record, so it stays out, as does their code.
 */
export async function exportWorker(db: Db, userId: string, now: number): Promise<StaffExport> {
  const { account, consents } = await accountOf(db, userId);
  const q = (sql: string) => db.prepare(sql).bind(userId);
  // Each kind of entry is its own query rather than one compound SELECT: the same answer on every
  // SQLite, D1's included, and each stays readable.
  const ENTRIES: readonly [kind: string, sql: string][] = [
    ['consultation', 'SELECT id, patient_id, created_at AS at FROM consultations WHERE author_id = ?1'],
    ['consultation_retracted', 'SELECT id, patient_id, retracted_at AS at FROM consultations WHERE retracted_by = ?1'],
    ['result', 'SELECT id, patient_id, created_at AS at FROM results WHERE author_id = ?1'],
    ['result_retracted', 'SELECT id, patient_id, retracted_at AS at FROM results WHERE retracted_by = ?1'],
    ['stage', 'SELECT id, patient_id, created_at AS at FROM stage_changes WHERE set_by = ?1'],
    ['medicine_added', 'SELECT id, patient_id, created_at AS at FROM medicines WHERE entered_by = ?1'],
    ['medicine_ended', 'SELECT id, patient_id, ended_at AS at FROM medicines WHERE ended_by = ?1'],
    ['answer', 'SELECT id, patient_id, answered_at AS at FROM questions WHERE answered_by = ?1'],
    ['check_in', 'SELECT id, patient_id, logged_at AS at FROM check_ins WHERE worker_id = ?1'],
    ['share_ended', 'SELECT id, patient_id, revoked_at AS at FROM shares WHERE revoked_by = ?1'],
    ['patient_code_used', 'SELECT NULL AS id, patient_id, used_at AS at FROM patient_codes WHERE used_by = ?1'],
  ];
  const [status, shares, ...entryResults] = await db.batch([
    q('SELECT facility_id, verified_at, verification_note, suspended_at, created_at FROM workers WHERE user_id = ?1'),
    q('SELECT id, patient_id, created_via, created_at, revoked_at FROM shares WHERE worker_id = ?1 ORDER BY created_at'),
    ...ENTRIES.map(([, sql]) => q(sql)),
  ]);
  const entries: Row[] = ENTRIES.flatMap(([kind], i) => ((entryResults[i]?.results ?? []) as Row[]).map((row): Row => ({ kind, ...row })));
  entries.sort((a, b) => Number(a['at']) - Number(b['at']) || String(a['kind']).localeCompare(String(b['kind'])));
  const statusRow = ((status?.results ?? []) as Row[])[0];
  return {
    format: 'tb-ph-my-care',
    version: 1,
    exported_at: new Date(now).toISOString(),
    account,
    consents,
    worker: {
      status: statusRow ? times(statusRow, ['verified_at', 'suspended_at', 'created_at']) : null,
      shares: ((shares?.results ?? []) as Row[]).map((row) => times(row, ['created_at', 'revoked_at'])),
      entries: entries.map((row) => times(row, ['at'])),
    },
  };
}

/** An admin's export: their profile and consents. The app's admin role has no record routes (T14). */
export async function exportAdmin(db: Db, userId: string, now: number): Promise<StaffExport> {
  const { account, consents } = await accountOf(db, userId);
  return { format: 'tb-ph-my-care', version: 1, exported_at: new Date(now).toISOString(), account, consents };
}
