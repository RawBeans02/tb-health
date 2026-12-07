// My patients' words from the API's answers (src/lib/care/patients.ts; design/v8/Doctor.dc.html;
// phase D's D8): the row's meta line, the why line, the chips' filter, and the record's groups.
// Made-up records only.
import { describe, expect, it } from 'vitest';
import { careChecked, careFeel, careKind, careStage, careWhy } from '../../src/content/mycare.ts';
import { careHow, myPatients } from '../../src/content/patients.ts';
import { pick } from '../../src/content/types.ts';
import { dot, groups, lastFollow, rowMeta, shown, whyLine, type ListPatient, type PatientRecord } from '../../src/lib/care/patients.ts';

const t = pick(myPatients, 'en');
const labels = { stages: pick(careStage, 'en'), kinds: pick(careKind, 'en'), feel: pick(careFeel, 'en'), why: pick(careWhy, 'en'), checked: pick(careChecked, 'en'), how: pick(careHow, 'en') };
const reasons = (over: Partial<ListPatient['reasons']> = {}): ListPatient['reasons'] => ({ missed: [], missed_open: false, flags: [], complaints: [], last_check_in: null, ...over });
const row = (over: Partial<ListPatient> = {}): ListPatient => ({
  id: 'p1',
  display_name: 'Sample patient',
  stage: 'continuation',
  month: { month: 3, months: 6 },
  days: ['taken', 'taken', 'missed', 'none', 'taken', 'missed', 'today'],
  complete: 3,
  counted: 5,
  status: 'check',
  open: true,
  reasons: reasons(),
  ...over,
});

describe('a row of the list (Doctor.dc.html:78-86, :307, :313)', () => {
  it('shows the stage with the month in treatment, and weekSum or noDoses', () => {
    expect(rowMeta(row(), t, labels)).toEqual({ stage: 'Treatment: months 3 to 6, month 3 of 6', week: '3 of 5 days' });
    const nothingDue = ['none', 'none', 'none', 'none', 'none', 'none', 'none'] as const;
    expect(rowMeta(row({ stage: 'testing', month: null, days: [...nothingDue], complete: 0, counted: 0 }), t, labels)).toEqual({ stage: 'Getting tested', week: 'No doses due' });
    expect(rowMeta(row({ stage: null, month: null }), t, labels).stage).toBe('');
  });

  it("says today's doses aren't marked yet when the week counts no day and today's are still open, not No doses due", () => {
    const firstDay = ['none', 'none', 'none', 'none', 'none', 'none', 'today'] as const;
    expect(rowMeta(row({ month: { month: 1, months: 6 }, days: [...firstDay], complete: 0, counted: 0 }), t, labels).week).toBe(t.todayOpen);
    expect(rowMeta(row({ days: ['none', 'none', 'none', 'none', 'none', 'none', 'none'], complete: 0, counted: 0 }), t, labels).week).toBe(t.noDoses);
    expect(rowMeta(row({ days: ['none', 'none', 'none', 'none', 'none', 'taken', 'today'], complete: 1, counted: 1 }), t, labels).week).toBe('1 of 1 days');
  });

  it('draws a dot per day: filled all taken, a ring a dose missed, a blank today or nothing due', () => {
    expect(row().days.map(dot)).toEqual(['1', '1', '0', 'x', '1', '0', 'x']);
  });
});

describe('the why line (Doctor.dc.html:304; DB16)', () => {
  it("follows the API's open, whatever the status, joining missed days and flagged complaints", () => {
    const why = reasons({
      missed: ['2026-11-18', '2026-11-19'],
      missed_open: true,
      flags: [
        { item: 'yellow', on: '2026-11-20', at: null, open: true },
        { item: 'vision', on: '2026-11-20', at: null, open: true },
        { item: 'yellow', on: '2026-11-19', at: null, open: true },
      ],
    });
    expect(whyLine(true, why, t, labels)).toBe('Missed 2 of the last 7 days. Reported: Yellow eyes or skin, Blurred vision');
    expect(whyLine(false, why, t, labels)).toBe('');
    expect(whyLine(true, reasons({ missed: ['2026-11-18'], flags: [{ item: 'vision', on: '2026-11-20', at: null, open: true }] }), t, labels)).toBe('Reported: Blurred vision');
  });

  it("words only the reasons the rule still holds open: it keeps no count of its own, and names no complaint a check-in answered (G2-9)", () => {
    expect(whyLine(true, reasons({ missed: ['2026-11-18'], missed_open: true }), t, labels)).toBe('Missed 1 of the last 7 days');
    expect(whyLine(true, reasons({ missed: ['2026-11-18', '2026-11-19'], flags: [{ item: 'vision', on: '2026-11-20', at: null, open: true }] }), t, labels)).toBe('Reported: Blurred vision');
    const answered = [
      { item: 'yellow', on: '2026-11-17', at: null, open: false },
      { item: 'vision', on: '2026-11-20', at: null, open: true },
    ];
    expect(whyLine(true, reasons({ missed: ['2026-11-18', '2026-11-19'], missed_open: true, flags: answered }), t, labels)).toBe('Missed 2 of the last 7 days. Reported: Blurred vision');
  });
});

describe("the chips' filter (Doctor.dc.html:305-306; DB19)", () => {
  it('shows all, by status, or any complaint in 7 days whatever the status', () => {
    const rows = [row({ id: 'a', status: 'check' }), row({ id: 'b', status: 'ok', reasons: reasons({ complaints: ['nausea'] }) }), row({ id: 'c', status: 'new', reasons: reasons({ complaints: ['rash'] }) })];
    expect(shown(rows, 'all').map((r) => r.id)).toEqual(['a', 'b', 'c']);
    expect(shown(rows, 'check').map((r) => r.id)).toEqual(['a']);
    expect(shown(rows, 'ok').map((r) => r.id)).toEqual(['b']);
    expect(shown(rows, 'feel').map((r) => r.id)).toEqual(['b', 'c']);
  });
});

const record = (over: Partial<PatientRecord> = {}): PatientRecord => ({
  id: 'p1',
  display_name: 'Sample patient',
  updated_at: '2026-11-20T02:00:00.000Z',
  today: '2026-11-20',
  stage: 'continuation',
  progress: null,
  status: 'ok',
  open: false,
  reasons: reasons(),
  days: [],
  summary: { full: 0, missed: 0, counted: 0 },
  today_doses: 'none',
  feelings: [],
  missed: [],
  check_ins: [],
  questions: [],
  results: [],
  consultations: [],
  medicines: [],
  weights: [],
  weight_first: null,
  household: null,
  ...over,
});

describe("the record's groups (Doctor.dc.html:94-139, :349; DB20)", () => {
  it("come in the design's order, each empty when nothing is recorded", () => {
    const all = groups(record(), t, labels, 'en');
    expect(all.map((g) => g.title)).toEqual(['How they feel', 'Missed doses', 'Check-ins', 'Questions', 'Medicines', 'Results', 'Consultations', 'Weight', 'People they live with']);
    expect(all.every((g) => g.items.length === 0)).toBe(true);
  });

  it("word each entry as the design does, dates in Manila", () => {
    const full = record({
      feelings: [{ feel_on: '2026-11-20', items: ['nausea', 'rash'], note: 'Sample record fixture' }],
      missed: [{ missed_on: '2026-11-19', reason: 'ranout' }, { missed_on: '2026-11-18', reason: null }],
      check_ins: [{ id: 'c1', how: 'call', agreed: 'Sample record fixture', contacted_at: '2026-11-19T16:30:00.000Z', worker_name: 'Sample nurse' }],
      questions: [
        { id: 'q1', text: 'Sample question', asked_at: '2026-11-19T01:00:00.000Z', answer: null, answered_by_name: null, answered_at: null },
        { id: 'q2', text: 'Sample question', asked_at: '2026-11-18T01:00:00.000Z', answer: 'Sample answer', answered_by_name: 'Sample nurse', answered_at: '2026-11-19T01:00:00.000Z' },
      ],
      medicines: [
        { id: 'm1', name: 'Sample tablet', amount: '1 tablet', note: null, entered_by_role: 'patient', times: ['07:00', '19:30'] },
        { id: 'm2', name: 'Sample syrup', amount: null, note: null, entered_by_role: 'worker', times: ['08:00'] },
      ],
      results: [{ id: 'r1', result_on: '2026-11-02', kind: 'xpert', text: 'Sample result' }],
      consultations: [
        { id: 'v1', seen_on: '2026-11-03', place: 'Sample health center', seen_by: null, notes: 'Sample notes.', next_visit_on: '2026-12-01', author_role: 'patient', mine: false },
        { id: 'v2', seen_on: '2026-11-02', place: null, seen_by: 'Sample nurse', notes: 'Sample note.', next_visit_on: null, author_role: 'worker', mine: true },
      ],
      weights: [{ weighed_on: '2026-11-20', kg: 52.5 }, { weighed_on: '2026-11-01', kg: 50 }],
      weight_first: { weighed_on: '2026-11-01', kg: 50 },
      household: { total: 4, under_5: 1, checked: 'some' },
    });
    const items = Object.fromEntries(groups(full, t, labels, 'en').map((g) => [g.title, g.items]));
    expect(items['How they feel']).toEqual([{ meta: 'Nov 20, 2026', title: 'Nausea or vomiting, Skin rash or itching', body: 'Sample record fixture' }]);
    expect(items['Missed doses']!.map((i) => i.title)).toEqual(['I ran out of medicine', 'No reason given yet']);
    // 16:30 UTC is 00:30 the next day in Manila.
    expect(items['Check-ins']).toEqual([{ meta: 'Nov 20, 2026, Phone call', title: 'Sample record fixture', body: 'Sample nurse' }]);
    expect(items['Questions']).toEqual([
      { meta: 'Asked Nov 19, 2026, Not answered yet', title: 'Sample question', body: '', questionId: 'q1' },
      { meta: 'Asked Nov 18, 2026, Answered Nov 19, 2026', title: 'Sample question', body: 'Sample answer' },
    ]);
    // Who added each medicine and consultation, after its line's date or times (MC37).
    expect(items['Medicines']).toEqual([
      { meta: '7:00 AM, 7:30 PM', title: 'Sample tablet', body: '1 tablet', by: 'Added by the patient' },
      { meta: '8:00 AM', title: 'Sample syrup', body: '', by: 'Added by a health worker' },
    ]);
    expect(items['Results']).toEqual([{ meta: 'Nov 2, 2026', title: 'Sputum test (Xpert)', body: 'Sample result' }]);
    // The health worker's own note carries its id, for its Remove (T15; MC20); another's doesn't.
    expect(items['Consultations']).toEqual([
      { meta: 'Nov 3, 2026, Sample health center', title: 'Consultation', body: 'Sample notes. Next visit: Dec 1, 2026.', by: 'Added by the patient' },
      { meta: 'Nov 2, 2026', title: 'Sample nurse', body: 'Sample note.', by: 'Added by a health worker', noteId: 'v2' },
    ]);
    expect(items['Weight']).toEqual([
      { meta: 'Nov 20, 2026', title: '52.5 kg', body: 'Up 2.5 kg since Nov 1, 2026' },
      { meta: 'Nov 1, 2026', title: '50.0 kg', body: '' },
    ]);
    expect(items['People they live with']).toEqual([{ meta: '', title: expect.stringContaining('4'), body: '' }]);
    expect(lastFollow(full, t, labels, 'en')).toBe('Last check-in: Nov 20, 2026, Phone call. Sample record fixture');
  });
});
