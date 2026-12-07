// Worst-case data on My care's pages (phase F, G8; the break-ui skill), as tests/e2e/worst.spec.ts does
// for the public site. Each field shown holds the longest text the API takes (src/lib/care/limits.ts),
// names and words that can't break, and a health worker has 200 patients, on a 320px phone, in Filipino
// and in English. No sideways scroll, nothing off the screen or cut off (the public pass's probes), no
// template leftovers, and axe clean. Made-up data only: every text holds "Sample".
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { myCare } from '../../../src/content/mycare.ts';
import { myPatients } from '../../../src/content/patients.ts';
import { LIMITS } from '../../../src/lib/care/limits.ts';
import { harnessProbe, outsideProblems } from '../probes.ts';
import { expect, test } from './fixtures.ts';
import { PATIENT, sampleList, samplePatient, sampleRecord, stubApi, TODAY, WORKER } from './api.ts';

/** A word of `n` characters with nowhere to break, as a name or a pasted code can be. */
const unbroken = (n: number) => 'Sample'.concat('Pangalanwalangpatlang'.repeat(Math.ceil(n / 20))).slice(0, n);
/** Text of `n` characters in long Filipino words, opening with a 30-character word that can't break. */
const words = (n: number) => `Sample ${unbroken(30)} `.concat('pangmatagalang tala tungkol sa gamutan '.repeat(Math.ceil(n / 30))).slice(0, n).trimEnd();

const NAME = LIMITS.signup.display_name;
/** Every complaint at once (careFeel, "fine" aside). */
const FEELINGS = ['nausea', 'appetite', 'joint', 'rash', 'tingling', 'dizzy', 'yellow', 'vision', 'other'];
/** The sample list's longest facility name (79 characters). */
const FACILITY = 'manila-central-university-dr-filemon-d-tanchoco-sr-medical-foundation-inc-caloocan-city';
const TIMES = ['06:00', '12:00', '18:00', '22:00'];

/** GET /care with every field at its longest. */
function worstRecord() {
  return {
    ...sampleRecord(),
    doses: TIMES.map((time, i) => ({
      time_id: `synthetic-time-${i}`,
      medicine_id: `synthetic-med-${i}`,
      name: i === 0 ? unbroken(LIMITS.medicine.name) : words(LIMITS.medicine.name),
      amount: words(LIMITS.medicine.amount),
      note: words(LIMITS.medicine.note),
      time,
      taken_at: i === 1 ? '2026-11-22T22:05:00.000Z' : null,
    })),
    next_visit: { on: '2026-12-01', place: unbroken(LIMITS.consultation.place), place_id: null },
    feeling_today: { id: 'synthetic-feel-1', feel_on: TODAY, items: FEELINGS, note: words(LIMITS.feeling.note), recorded_at: '2026-11-23T01:00:00.000Z', flagged: true },
    feeling_last: { feel_on: '2026-11-20', items: FEELINGS, note: words(LIMITS.feeling.note) },
    questions: [
      { id: 'synthetic-q-w1', text: words(LIMITS.question.text), asked_at: '2026-11-20T02:00:00.000Z', answer: words(LIMITS.answer.answer), answered_by_name: unbroken(NAME), answered_at: '2026-11-21T02:00:00.000Z' },
      { id: 'synthetic-q-w2', text: unbroken(LIMITS.question.text), asked_at: '2026-11-22T02:00:00.000Z', answer: null, answered_by_name: null, answered_at: null },
    ],
    household: { total: 20, under_5: 9, checked: 'some' },
    shares: [0, 1, 2].map((i) => ({ id: `synthetic-share-w${i}`, display_name: i === 0 ? unbroken(NAME) : words(NAME), facility_id: FACILITY, since: '2026-11-10T02:00:00.000Z' })),
  };
}

/** GET /care/records, each kind at its longest. */
const ENTRIES: Record<string, unknown[]> = {
  visits: [
    {
      id: 'synthetic-visit-w',
      seen_on: '2026-11-03',
      place: unbroken(LIMITS.consultation.place),
      seen_by: unbroken(LIMITS.consultation.seen_by),
      notes: words(LIMITS.consultation.notes),
      next_visit_on: '2026-12-01',
      author_role: 'worker',
      created_at: '2026-11-03T02:00:00.000Z',
    },
  ],
  results: [
    { id: 'synthetic-result-w1', result_on: '2026-10-02', kind: 'xpert', text: words(LIMITS.result.text), author_role: 'patient', created_at: '2026-10-02T02:00:00.000Z' },
    { id: 'synthetic-result-w2', result_on: '2026-10-01', kind: 'other', text: unbroken(LIMITS.result.text), author_role: 'patient', created_at: '2026-10-01T02:00:00.000Z' },
  ],
  medicines: [
    {
      id: 'synthetic-med-w',
      name: unbroken(LIMITS.medicine.name),
      amount: words(LIMITS.medicine.amount),
      note: words(LIMITS.medicine.note),
      starts_on: '2026-10-01',
      ends_on: null,
      entered_by_role: 'worker',
      created_at: '2026-10-01T02:00:00.000Z',
      times: TIMES,
    },
  ],
};

/** The rule's reasons, every kind at once. */
const REASONS = {
  missed: ['2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22'],
  missed_open: true,
  flags: [
    { item: 'yellow', on: TODAY, at: '2026-11-23T01:00:00.000Z', open: true },
    { item: 'vision', on: TODAY, at: '2026-11-23T01:00:00.000Z', open: true },
  ],
  complaints: FEELINGS,
  last_check_in: '2026-11-21T02:00:00.000Z',
};

/** GET /worker/patients: 200 patients, the first with a name that can't break, every third with every reason. */
function worstList() {
  const base = sampleList().patients;
  const patients = Array.from({ length: 200 }, (_, i) => {
    const row = base[i % base.length]!;
    return { ...row, id: `synthetic-worst-${i}`, display_name: i === 0 ? unbroken(NAME) : `${words(NAME - 4)} ${i}`, reasons: i % 3 === 0 ? REASONS : row.reasons };
  });
  const count = (keep: (p: (typeof patients)[number]) => boolean) => patients.filter(keep).length;
  return { today: TODAY, counts: { all: 200, check: count((p) => p.status === 'check'), feel: count((p) => p.reasons.complaints.length > 0), ok: count((p) => p.status === 'ok') }, patients };
}

/** GET /worker/patients/{pid} with every field at its longest. */
function worstPatient(id: string, name: string) {
  return {
    ...samplePatient('synthetic-patient-a')!,
    id,
    display_name: name,
    reasons: REASONS,
    feelings: [{ feel_on: TODAY, items: FEELINGS, note: words(LIMITS.feeling.note) }],
    missed: REASONS.missed.map((date, i) => ({ missed_on: date, reason: i % 2 ? 'forgot' : null })),
    check_ins: [{ id: 'synthetic-checkin-w', how: 'visit', agreed: words(LIMITS.checkIn.agreed), contacted_at: '2026-11-21T02:00:00.000Z', worker_name: unbroken(NAME) }],
    questions: [
      { id: 'synthetic-question-w1', text: unbroken(LIMITS.question.text), asked_at: '2026-11-22T01:00:00.000Z', answer: null, answered_by_name: null, answered_at: null },
      { id: 'synthetic-question-w2', text: words(LIMITS.question.text), asked_at: '2026-11-20T01:00:00.000Z', answer: words(LIMITS.answer.answer), answered_by_name: unbroken(NAME), answered_at: '2026-11-21T01:00:00.000Z' },
    ],
    results: [{ id: 'synthetic-result-w', result_on: '2026-10-02', kind: 'xpert', text: words(LIMITS.result.text) }],
    // A health worker's own note and medicine: the longer "who added it" label in both languages (MC37), and the note's Remove beside it.
    consultations: [{ id: 'synthetic-visit-w', seen_on: '2026-11-03', place: unbroken(LIMITS.consultation.place), seen_by: unbroken(LIMITS.consultation.seen_by), notes: words(LIMITS.workerNote.notes), next_visit_on: '2026-12-01', author_role: 'worker', mine: true }],
    medicines: [{ id: 'synthetic-med-w', name: unbroken(LIMITS.medicine.name), amount: words(LIMITS.medicine.amount), note: words(LIMITS.medicine.note), entered_by_role: 'worker', times: TIMES }],
    household: { total: 20, under_5: 9, checked: 'some' },
  };
}

/** Where text can spill: the page, the header and tab bar, the banner, and an open sheet. */
const SCOPE = 'main *, .site-header *, .tab-bar *, .tb-banner *, [role="dialog"] *';

/** The public pass's layout checks and axe, soft, so one run lists every break. */
async function check(page: Page, state: string) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
  const probe = await harnessProbe(page);
  expect.soft(probe.sideways, `${state}: sideways scroll`).toBeLessThanOrEqual(0);
  expect.soft(probe.holes, `${state}: template leftovers`).toEqual([]);
  expect.soft(await outsideProblems(page, SCOPE), `${state}: off the screen or cut off`).toEqual([]);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect.soft(results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(', ')}`), `${state}: axe`).toEqual([]);
}

test.describe.configure({ timeout: 180_000 });

for (const lang of ['fil', 'en'] as const) {
  const at = (path: string) => (lang === 'fil' ? `/fil${path}` : path);

  test.describe(`${lang}, on a 320px phone`, () => {
    test.use({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' });

    test('a patient: the record, each kind of record, and the account page', async ({ page }) => {
      const stub = await stubApi(page.context(), { ...PATIENT, display_name: unbroken(NAME) });
      stub.reply.set('GET /care', { status: 200, body: worstRecord() });
      await page.context().route('**/api/v1/care/records?**', (route) => {
        const kind = new URL(route.request().url()).searchParams.get('kind') ?? '';
        return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', headers: { 'Cache-Control': 'no-store' }, body: JSON.stringify({ kind, entries: ENTRIES[kind] ?? [], next: null }) });
      });
      await page.goto(at('/care'));
      await expect(page.locator('.c-hero')).toBeVisible();
      // The visit's line ends with who added it, the longer label (MC37): it's on the screen for the checks.
      await expect(page.locator('.c-entry-meta', { hasText: myCare.byHw[lang] })).toBeVisible();
      await check(page, 'the record, visits');
      for (const tab of ['tabR', 'tabM'] as const) {
        await page.getByRole('button', { name: myCare[tab][lang], exact: true }).click();
        await expect(page.getByRole('button', { name: myCare[tab][lang], exact: true })).toHaveAttribute('aria-pressed', 'true');
        // And the medicine's times line (MC37).
        if (tab === 'tabM') await expect(page.locator('.c-entry-meta', { hasText: myCare.byHw[lang] })).toBeVisible();
        await check(page, `the record, ${tab}`);
      }
      await page.goto(at('/care/account'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await check(page, 'the account page');
    });

    test('a health worker: 200 patients, the longest record, and the Answer sheet', async ({ page }) => {
      const stub = await stubApi(page.context(), { ...WORKER, display_name: unbroken(NAME) });
      stub.patients = worstList();
      const first = stub.patients.patients[0]!;
      stub.reply.set(`GET /worker/patients/${first.id}`, { status: 200, body: worstPatient(first.id, unbroken(NAME)) });
      await page.goto(at('/care/patients'));
      await expect(page.locator('.c-prow')).toHaveCount(200);
      await check(page, 'the list');
      await page.locator('.c-prow', { hasText: unbroken(NAME) }).click();
      await expect(page.getByRole('heading', { level: 2, name: unbroken(NAME) })).toBeVisible();
      // The medicine's and the note's lines end with who added them, the longer label (MC37).
      await expect(page.locator('.c-entry-meta', { hasText: myPatients.byHw[lang] })).toHaveCount(2);
      await check(page, 'the record');
      await page.getByRole('button', { name: myPatients.ansBtn[lang] }).first().click();
      await expect(page.getByRole('dialog', { name: myPatients.ansH[lang] })).toBeVisible();
      await check(page, 'the Answer sheet');
    });
  });
}
