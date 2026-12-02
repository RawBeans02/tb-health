// The export (worker/db/export.ts) against the real schema, migrations 0001 to 0007: every table
// seeded (seed-all.ts), and every table in the schema exported or left out with a reason
// (MY-CARE-PLAN T15). A new table fails the first test until export.ts lists it. Made-up data only.
import { describe, expect, it } from 'vitest';
import { COLUMNS_NOT_AS_STORED, exportAdmin, exportRecord, exportWorker, EXPORTED, LEFT_OUT } from '../../../worker/db/export.ts';
import { nameOf, person, seedPatient, seedWorker, tableNames } from './seed-all.ts';
import { sqlite } from './sqlite.ts';

const NOW = 1_800_000_000_000;
const at = new Date(NOW).toISOString();

function seeded() {
  const { db, raw } = sqlite();
  const p = person('pp1', 1);
  const o = person('oo2', 2);
  const w = person('ww3', 3);
  const admin = person('aa4', 4);
  seedWorker(raw, w, admin, NOW);
  seedPatient(raw, p, w, NOW);
  seedPatient(raw, o, w, NOW);
  return { db, raw, p, o, w, admin };
}

describe('the export (db/export.ts against every table; T15)', () => {
  it('lists every table in the schema once: exported, or left out with a reason', () => {
    const { raw } = seeded();
    const listed = [...Object.keys(EXPORTED), ...Object.keys(LEFT_OUT)];
    expect(new Set(listed).size).toBe(listed.length);
    expect(listed.sort()).toEqual(tableNames(raw).sort());
    expect(Object.values(LEFT_OUT).every((reason) => reason.length > 10)).toBe(true);
  });

  it('has every column of every exported table in the file under its own name, or listed with the reason it is not', async () => {
    const { db, raw, p, w } = seeded();
    const keys = new Set<string>();
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') for (const [key, inner] of Object.entries(value)) (keys.add(key), walk(inner));
    };
    walk(await exportRecord(db, p.userId, NOW));
    walk(await exportWorker(db, w.userId, NOW));
    for (const table of Object.keys(EXPORTED)) {
      const columns = (raw.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[]).map((column) => column.name);
      const listed = COLUMNS_NOT_AS_STORED[table] ?? {};
      for (const column of columns) expect(column in listed || keys.has(column), `${table}.${column}`).toBe(true);
      for (const column of Object.keys(listed)) expect(columns, `${table}.${column} is listed but isn't in the schema`).toContain(column);
    }
  });

  it("holds the patient's account, consents and every part of the record, with times as ISO 8601 UTC", async () => {
    const { db, p, w } = seeded();
    const file = await exportRecord(db, p.userId, NOW + 1);
    const m = p.mark;
    expect(file).toMatchObject({ format: 'tb-ph-my-care', version: 1, exported_at: new Date(NOW + 1).toISOString() });
    expect(file.account).toEqual({ id: p.userId, role: 'patient', display_name: nameOf(p, 'patient'), lang: 'en', phone_number: p.phone, adult_confirmed_at: at, created_at: at, updated_at: at, last_seen_at: at });
    expect(file.consents).toEqual([{ id: `${m}-consent`, kind: 'health_records', notice_version: 'care-draft-1', lang: 'en', agreed_at: at, withdrawn_at: null }]);
    const record = file.record as Record<string, unknown>;
    expect(record['treatment']).toEqual({ treatment_start_on: '2026-11-01', planned_months: 6, next_visit_on: '2026-12-01', next_visit_place: 'Sample clinic', next_visit_place_id: null, reminder_on: true, reminder_time: '08:00', updated_at: at });
    expect(record['stage_changes']).toEqual([{ id: `${m}-stage`, stage: 'intensive', effective_on: '2026-11-01', set_by_role: 'worker', created_at: at }]);
    expect(record['medicines']).toEqual([{ id: `${m}-medicine`, name: 'Sample medicine', amount: '1 tablet', note: null, starts_on: '2026-11-01', ends_on: null, entered_by_role: 'worker', created_at: at, ended_at: null, times: ['08:00'] }]);
    expect(record['doses']).toEqual([{ id: `${m}-dose`, medicine_id: `${m}-medicine`, time_of_day: '08:00', dose_on: '2026-11-02', taken_at: at, undone_at: null }]);
    expect(record['consultations']).toEqual([{ id: `${m}-consultation`, seen_on: '2026-11-01', place: null, seen_by: nameOf(w, 'worker'), notes: 'Sample note', next_visit_on: null, author_role: 'worker', created_at: at, retracted_at: null }]);
    expect(record['results']).toEqual([{ id: `${m}-result`, result_on: '2026-11-01', kind: 'smear', text: 'Sample result', author_role: 'patient', created_at: at, retracted_at: null }]);
    expect(record['feelings']).toEqual([{ id: `${m}-feeling`, feel_on: '2026-11-02', recorded_at: at, note: 'Sample', list_version: 'sample-list', superseded_at: null, items: ['fine'] }]);
    expect(record['missed_reasons']).toEqual([{ id: `${m}-missed`, missed_on: '2026-11-03', reason: 'forgot', recorded_at: at, superseded_at: null }]);
    expect(record['weights']).toEqual([{ id: `${m}-weight`, weighed_on: '2026-11-02', kg: 55, entered_by_role: 'patient', recorded_at: at, superseded_at: null }]);
    expect(record['questions']).toEqual([{ id: `${m}-question`, text: 'Sample question?', asked_at: at, answer: 'Sample answer.', answered_by_name: nameOf(w, 'worker'), answered_at: at, retracted_at: null }]);
    expect(record['household']).toEqual({ total: 3, under_5: 1, checked: 'some', updated_at: at });
    expect(record['check_ins']).toEqual([{ id: `${m}-checkin`, worker_name: nameOf(w, 'worker'), how: 'call', agreed: 'Sample plan', contacted_at: at, logged_at: at }]);
    expect(file.sharing).toEqual({
      shares: [{ id: `${m}-share`, worker_name: nameOf(w, 'worker'), worker_facility_id: 'sample-facility', created_via: 'worker_code', created_at: at, revoked_at: null }],
      codes: [{ created_at: at, expires_at: new Date(NOW + 600_000).toISOString(), used_at: at }],
    });
  });

  it('keeps retracted visits, results and questions in the file, with when, and not who retracted them (plan 3.1)', async () => {
    const { db, raw, p, w } = seeded();
    const later = NOW + 60_000;
    // The patient's own result, and the health worker's visit as the DPO retracts one by hand (RUNBOOK 8).
    raw.prepare('UPDATE results SET retracted_at = ?, retracted_by = ? WHERE patient_id = ?').run(later, p.userId, p.userId);
    raw.prepare('UPDATE consultations SET retracted_at = ?, retracted_by = ? WHERE patient_id = ?').run(later, w.userId, p.userId);
    raw.prepare('UPDATE questions SET retracted_at = ? WHERE patient_id = ?').run(later, p.userId);
    const file = await exportRecord(db, p.userId, NOW);
    const record = file.record as Record<string, Record<string, unknown>[]>;
    for (const [table, mark] of [
      ['consultations', 'consultation'],
      ['results', 'result'],
      ['questions', 'question'],
    ] as const) {
      expect(record[table]?.map((row) => [row['id'], row['retracted_at']])).toEqual([[`${p.mark}-${mark}`, new Date(later).toISOString()]]);
      expect(Object.keys(record[table]?.[0] ?? {})).not.toContain('retracted_by');
    }
    expect(JSON.stringify(file)).not.toContain(w.userId);
  });

  it("holds nothing of anyone else: no other patient, and no health worker's id, number or code", async () => {
    const { db, p, o, w } = seeded();
    const file = JSON.stringify(await exportRecord(db, p.userId, NOW));
    for (const value of [o.mark, o.phone, o.key, w.userId, w.phone, w.key, `${w.mark}-SHARECODE`]) expect(file).not.toContain(value);
  });

  it('holds no hash, token, PIN or code', async () => {
    const { db, p } = seeded();
    const file = JSON.stringify(await exportRecord(db, p.userId, NOW));
    for (const value of ['made-up-pin-hash', `${p.mark}-token`, `${p.mark}-code-hmac`, `${p.mark}-patient-code-hmac`, `${p.mark}-invite-hmac`, p.key]) expect(file).not.toContain(value);
  });

  it("gives a health worker their profile, status, shares and the entries they wrote, as ids and dates only", async () => {
    const { db, p, o, w } = seeded();
    const file = await exportWorker(db, w.userId, NOW);
    expect(file.account).toMatchObject({ id: w.userId, role: 'worker', display_name: nameOf(w, 'worker'), phone_number: w.phone });
    expect(file.consents.map((row) => row['id'])).toEqual([`${w.mark}-consent`]);
    expect(file.worker?.status).toEqual({ facility_id: 'sample-facility', verified_at: at, verification_note: null, suspended_at: null, created_at: at });
    expect(file.worker?.shares.map((row) => row['patient_id']).sort()).toEqual([o.userId, p.userId].sort());
    const kinds = (file.worker?.entries ?? []).map((row) => `${String(row['kind'])} ${String(row['patient_id'])}`).sort();
    const each = ['answer', 'check_in', 'consultation', 'medicine_added', 'patient_code_used', 'stage'];
    expect(kinds).toEqual([...each.map((kind) => `${kind} ${o.userId}`), ...each.map((kind) => `${kind} ${p.userId}`)].sort());
    expect((file.worker?.entries ?? []).every((row) => row['at'] === at)).toBe(true);
    const text = JSON.stringify(file);
    for (const value of ['Sample note', 'Sample medicine', 'Sample question?', 'Sample answer.', 'Sample plan', 'Sample clinic', `${w.mark}-SHARECODE`, w.key, p.phone, o.phone, 'made-up-pin-hash', 'hmac'])
      expect(text).not.toContain(value);
  });

  it('gives an admin their profile and nothing of any record', async () => {
    const { db, admin } = seeded();
    const file = await exportAdmin(db, admin.userId, NOW);
    expect(file.account).toMatchObject({ id: admin.userId, role: 'admin' });
    expect(Object.keys(file).sort()).toEqual(['account', 'consents', 'exported_at', 'format', 'version']);
  });
});
