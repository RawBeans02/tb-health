// Correcting an entry in a browser (MC20; plan 5.3; MY-CARE-PLAN 8.4), against the stub API (api.ts):
// a patient's Remove on their own visit, result and unanswered question, and a health worker's on
// their own note in My patients, each through its confirmation sheet. Made-up names and numbers only;
// each entry's path carries only its random id.
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { careKind, myCare } from '../../../src/content/mycare.ts';
import { myPatients } from '../../../src/content/patients.ts';
import { expect, test } from './fixtures.ts';
import { sampleList, stubApi, WORKER, type Stub } from './api.ts';

// The refusals the tests ask the stub for: 401 signed out, 403, 404 and 409 gone already, 503 down.
test.use({ expectedErrors: [/^Failed to load resource: the server responded with a status of (401|403|404|409|503)/] });

const en = (key: keyof typeof myCare) => myCare[key].en;

/** WCAG 2.2 AA rules, as axe tags them (qa.spec.ts), once the page's animations have ended. */
async function axe(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(', ')}`);
}

const VISIT = '/care/consultations/synthetic-visit-1/retract';
const RESULT = '/care/results/synthetic-result-1/retract';
const QUESTION = '/care/questions/synthetic-q-1/retract';

/**
 * My care with the patient's own visit and result (the stub's), a health worker's of each, and the
 * stub's unanswered question with an answered one. The health worker's entries and the answer are
 * this spec's own, so every other spec sees the stub's defaults.
 */
async function openRecord(page: Page, path = '/care') {
  const stub = await stubApi(page.context());
  stub.entries['visits'] = [
    ...stub.entries['visits']!,
    { id: 'synthetic-visit-2', seen_on: '2026-10-20', place: 'Sample barangay health station', seen_by: 'Sample midwife', notes: 'Sample worker notes.', next_visit_on: null, author_role: 'worker', created_at: '2026-10-20T02:00:00.000Z' },
  ];
  stub.entries['results'] = [...stub.entries['results']!, { id: 'synthetic-result-2', result_on: '2026-09-30', kind: 'xray', text: 'Sample worker result.', author_role: 'worker', created_at: '2026-09-30T02:00:00.000Z' }];
  stub.record.questions = [
    ...stub.record.questions,
    { id: 'synthetic-q-2', text: 'Sample answered question?', asked_at: '2026-11-18T02:00:00.000Z', answer: 'Sample answer.', answered_by_name: 'Sample Nurse', answered_at: '2026-11-19T02:00:00.000Z' },
  ];
  await page.goto(path);
  await expect(page.locator('.c-hero')).toBeVisible();
  return stub;
}

const sheet = (page: Page) => page.getByRole('dialog');
/** My records' rows, and the row holding `text`. */
const rows = (page: Page) => page.locator('section[aria-labelledby="rec-h"] .c-list > li');
const row = (page: Page, text: string) => rows(page).filter({ hasText: text });
/** The questions' rows, and the one holding `text`. */
const questions = (page: Page) => page.locator('section[aria-labelledby="q-h"] li.c-q');
const question = (page: Page, text: string) => questions(page).filter({ hasText: text });
const removeIn = (scope: Locator, name = en('remove')) => scope.getByRole('button', { name, exact: true });
const tab = (page: Page, key: 'tabC' | 'tabR' | 'tabM') => page.getByRole('button', { name: en(key), exact: true });
/** Tab and Shift+Tab: desktop WebKit, as Safari, moves to buttons only with Option held. */
const keys = (browserName: string) => (browserName === 'webkit' ? { next: 'Alt+Tab', back: 'Alt+Shift+Tab' } : { next: 'Tab', back: 'Shift+Tab' });

/**
 * The row's date line and title, as its Remove's description reads them (as Stop sharing names its
 * share): the date line without who added the entry, which follows it (MC37).
 */
async function rowName(scope: Locator) {
  return `${await scope.locator('.c-entry [id$="-date"], .c-entry [id$="-meta"]').innerText()} ${await scope.locator('.c-name').innerText()}`;
}

test.describe("a patient's Remove (MC20)", () => {
  test("shows on the patient's own visit and result and on an unanswered question, not on a health worker's entry or an answered question (T15)", async ({ page }) => {
    await openRecord(page);
    await expect(row(page, 'Sample worker notes.')).toBeVisible();
    await expect(removeIn(row(page, 'Sample notes.'))).toBeVisible();
    await expect(row(page, 'Sample worker notes.').getByRole('button')).toHaveCount(0);
    await tab(page, 'tabR').click();
    await expect(row(page, 'Sample worker result.')).toBeVisible();
    await expect(removeIn(row(page, 'Sample result.'))).toBeVisible();
    await expect(row(page, 'Sample worker result.').getByRole('button')).toHaveCount(0);
    await expect(removeIn(question(page, 'Sample question?'))).toBeVisible();
    await expect(question(page, 'Sample answered question?').getByRole('button')).toHaveCount(0);
    expect(await axe(page)).toEqual([]);
  });

  test("each Remove is described by its entry: a row's date line and title, a question's text and asked line (a11y)", async ({ page }) => {
    await openRecord(page);
    const visit = row(page, 'Sample notes.');
    await expect(visit.locator('.c-name')).toHaveText('Sample nurse');
    await expect(removeIn(visit)).toHaveAccessibleDescription(await rowName(visit));
    await expect(removeIn(visit)).toHaveAccessibleDescription(/Sample health center Sample nurse$/);
    await tab(page, 'tabR').click();
    const result = row(page, 'Sample result.');
    await expect(removeIn(result)).toHaveAccessibleDescription(await rowName(result));
    await expect(removeIn(result)).toHaveAccessibleDescription(new RegExp(`${careKind.xpert.en.replace(/[()]/g, '\\$&')}$`));
    const asked = question(page, 'Sample question?');
    await expect(removeIn(asked)).toHaveAccessibleDescription(`Sample question? ${await asked.locator('.c-muted').innerText()}`);
    await expect(removeIn(asked)).toHaveAccessibleDescription(new RegExp(`${en('qWait')}$`));
  });

  test('its sheet shows W77, the entry as its row shows it, W78 and W79; Cancel sends nothing and gives focus back to that Remove', async ({ page }) => {
    const stub = await openRecord(page);
    const visit = row(page, 'Sample notes.');
    await removeIn(visit).click();
    const dialog = page.getByRole('dialog', { name: en('removeH') });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.c-entry')).toHaveText((await visit.locator('.c-entry').textContent())!);
    await expect(dialog.getByText(en('removeText'))).toBeVisible();
    await expect(dialog.getByText(en('removeFix'))).toBeVisible();
    await expect(removeIn(dialog)).toBeVisible();
    // Once it has finished coming in: mid-fade, axe measures the contrast of half-opaque text.
    await expect(dialog).toHaveCSS('opacity', '1');
    await expect(dialog).toHaveCSS('transform', 'none');
    expect(await axe(page)).toEqual([]);
    await dialog.getByRole('button', { name: en('cancel') }).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(removeIn(visit)).toBeFocused();
    expect(stub.writes).toEqual([]);
  });

  test("an unanswered question's sheet shows the question and its asked line", async ({ page }) => {
    await openRecord(page);
    const asked = question(page, 'Sample question?');
    await removeIn(asked).click();
    const dialog = page.getByRole('dialog', { name: en('removeH') });
    await expect(dialog.locator('.c-entry')).toHaveText(`Sample question?${await asked.locator('.c-muted').textContent()}`);
    await expect(dialog.getByText(en('removeText'))).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(removeIn(asked)).toBeFocused();
  });

  for (const delayed of [false, true]) {
    const when = delayed ? ', with the reload slow' : '';
    test(`Remove takes a visit back with one request; the row goes and focus is on Add a consultation${when}`, async ({ page }) => {
      const stub = await openRecord(page);
      if (delayed) {
        stub.delay.set('GET /care', 1_500);
        stub.delay.set('GET /care/records', 1_500);
      }
      await removeIn(row(page, 'Sample notes.')).click();
      await removeIn(sheet(page)).click();
      await expect(sheet(page)).toHaveCount(0);
      await expect(row(page, 'Sample notes.')).toHaveCount(0);
      await expect(page.getByRole('button', { name: en('addC') })).toBeFocused();
      expect(stub.writes).toEqual([{ method: 'POST', path: VISIT, body: {} }]);
      // Once the record has reloaded, the health worker's visit is still there and focus stays put.
      await expect(row(page, 'Sample worker notes.')).toBeVisible();
      await page.waitForTimeout(delayed ? 1_800 : 300);
      await expect(page.getByRole('button', { name: en('addC') })).toBeFocused();
      await expect(rows(page)).toHaveCount(1);
    });

    test(`Remove takes a question back; focus is on Add a question${when}`, async ({ page }) => {
      const stub = await openRecord(page);
      if (delayed) stub.delay.set('GET /care', 1_500);
      await removeIn(question(page, 'Sample question?')).click();
      await removeIn(sheet(page)).click();
      await expect(sheet(page)).toHaveCount(0);
      await expect(question(page, 'Sample question?')).toHaveCount(0);
      await expect(page.getByRole('button', { name: en('qAdd') })).toBeFocused();
      expect(stub.writes).toEqual([{ method: 'POST', path: QUESTION, body: {} }]);
      await page.waitForTimeout(delayed ? 1_800 : 300);
      await expect(page.getByRole('button', { name: en('qAdd') })).toBeFocused();
      await expect(questions(page)).toHaveCount(1);
    });
  }

  test('Remove takes a result back; focus is on Add a result', async ({ page }) => {
    const stub = await openRecord(page);
    await tab(page, 'tabR').click();
    await removeIn(row(page, 'Sample result.')).click();
    await removeIn(sheet(page)).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(row(page, 'Sample result.')).toHaveCount(0);
    await expect(page.getByRole('button', { name: en('addR') })).toBeFocused();
    expect(stub.writes).toEqual([{ method: 'POST', path: RESULT, body: {} }]);
  });

  test('a 503 keeps the sheet open with W2 as its alert and the entry in place; Remove again then works', async ({ page }) => {
    const stub = await openRecord(page);
    stub.fail.set(`POST ${VISIT}`, 503);
    await removeIn(row(page, 'Sample notes.')).click();
    await removeIn(sheet(page)).click();
    await expect(sheet(page).getByRole('alert')).toHaveText(en('eMark'));
    await expect(removeIn(sheet(page))).not.toHaveAttribute('aria-disabled', 'true');
    await expect(row(page, 'Sample notes.')).toBeVisible();
    stub.fail.delete(`POST ${VISIT}`);
    await removeIn(sheet(page)).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(row(page, 'Sample notes.')).toHaveCount(0);
    expect(stub.writes).toEqual([
      { method: 'POST', path: VISIT, body: {} },
      { method: 'POST', path: VISIT, body: {} },
    ]);
  });

  test('while the request is out the sheet is busy, and a second press sends nothing', async ({ page }) => {
    const stub = await openRecord(page);
    stub.delay.set(`POST ${VISIT}`, 1_000);
    await removeIn(row(page, 'Sample notes.')).click();
    await removeIn(sheet(page)).click();
    await expect(sheet(page).locator('form')).toHaveAttribute('aria-busy', 'true');
    await expect(removeIn(sheet(page))).toHaveAttribute('aria-disabled', 'true');
    // Pressed again: aria-disabled keeps it in the Tab order, so the page itself must ignore it.
    await removeIn(sheet(page)).click({ force: true });
    await expect(sheet(page)).toHaveCount(0);
    expect(stub.writes).toEqual([{ method: 'POST', path: VISIT, body: {} }]);
  });

  test('with the reload slow, focus the person moves on from Add a consultation stays where they put it once the record has reloaded', async ({ page }) => {
    const stub = await openRecord(page);
    stub.delay.set('GET /care', 1_500);
    stub.delay.set('GET /care/records', 1_500);
    await removeIn(row(page, 'Sample notes.')).click();
    const reloaded = page.waitForResponse((response) => response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith('/care/records'));
    await removeIn(sheet(page)).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: en('addC') })).toBeFocused();
    await tab(page, 'tabR').focus();
    await reloaded;
    await page.waitForTimeout(300);
    await expect(tab(page, 'tabR')).toBeFocused();
  });

  for (const [what, scope, path, add] of [
    ['a visit', 'Sample notes.', VISIT, 'addC'],
    ['a question', 'Sample question?', QUESTION, 'qAdd'],
  ] as const) {
    test(`closed while the request is out, ${what} is still taken back, and focus goes to its list's Add once the row goes`, async ({ page }) => {
      const stub = await openRecord(page);
      stub.delay.set(`POST ${path}`, 1_000);
      const owner = what === 'a visit' ? row(page, scope) : question(page, scope);
      await removeIn(owner).click();
      await removeIn(sheet(page)).click();
      await expect(sheet(page).locator('form')).toHaveAttribute('aria-busy', 'true');
      await page.keyboard.press('Escape');
      await expect(sheet(page)).toHaveCount(0);
      await expect(removeIn(owner)).toBeFocused();
      await expect(owner).toHaveCount(0);
      await expect(page.getByRole('button', { name: en(add) })).toBeFocused();
      expect(stub.writes).toEqual([{ method: 'POST', path, body: {} }]);
    });
  }

  test("a question answered meanwhile (409 already_answered) closes the sheet; it comes back with its answer and no Remove", async ({ page }) => {
    const stub = await openRecord(page);
    await removeIn(question(page, 'Sample question?')).click();
    stub.record.questions = stub.record.questions.map((q) => (q.id === 'synthetic-q-1' ? { ...q, answer: 'Sample answer meanwhile.', answered_by_name: 'Sample Nurse', answered_at: '2026-11-23T01:00:00.000Z' } : q));
    await removeIn(sheet(page)).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.getByText(en('eMark'))).toHaveCount(0);
    await expect(question(page, 'Sample question?')).toContainText('Sample answer meanwhile.');
    await expect(question(page, 'Sample question?').getByRole('button')).toHaveCount(0);
    await expect(page.getByRole('button', { name: en('qAdd') })).toBeFocused();
  });

  test.describe('with the connection gone', () => {
    // The browser notes the dropped request as a failed load, in its own words.
    test.use({ expectedErrors: [/^Failed to load resource/] });

    test('a network failure keeps the sheet open with W2 and the entry in place', async ({ page }) => {
      await openRecord(page);
      await page.route(`**/api/v1${VISIT}`, (route) => route.abort('internetdisconnected'));
      await removeIn(row(page, 'Sample notes.')).click();
      await removeIn(sheet(page)).click();
      await expect(sheet(page).getByRole('alert')).toHaveText(en('eMark'));
      await expect(row(page, 'Sample notes.')).toBeVisible();
    });
  });

  for (const [status, why] of [
    [404, 'not the patient’s, or gone'],
    [409, 'taken back already'],
  ] as const) {
    test(`a ${status} (${why}) closes the sheet and reloads, with no line`, async ({ page }) => {
      const stub = await openRecord(page);
      await removeIn(row(page, 'Sample notes.')).click();
      await expect(sheet(page)).toBeVisible();
      // Taken back meanwhile, in another tab (409), or gone from the record (404).
      stub.entries['visits'] = stub.entries['visits']!.filter((e) => (e as { id: string }).id !== 'synthetic-visit-1');
      if (status === 409) stub.retracted.add('synthetic-visit-1');
      const reload = page.waitForRequest((request) => request.method() === 'GET' && new URL(request.url()).pathname.endsWith('/care/records'));
      await removeIn(sheet(page)).click();
      await reload;
      await expect(sheet(page)).toHaveCount(0);
      await expect(page.getByText(en('eMark'))).toHaveCount(0);
      await expect(row(page, 'Sample notes.')).toHaveCount(0);
      await expect(page.getByRole('button', { name: en('addC') })).toBeFocused();
    });
  }

  test('a 403 closes the sheet and reloads the record; the entry stays, and focus goes back to its Remove', async ({ page }) => {
    const stub = await openRecord(page);
    stub.fail.set(`POST ${VISIT}`, 403);
    await removeIn(row(page, 'Sample notes.')).click();
    const reload = page.waitForRequest((request) => request.method() === 'GET' && new URL(request.url()).pathname.endsWith('/care'));
    await removeIn(sheet(page)).click();
    await reload;
    await expect(sheet(page)).toHaveCount(0);
    await expect(removeIn(row(page, 'Sample notes.'))).toBeFocused();
  });

  test('a 401 shows the signed-out page, and the sheet goes with the record', async ({ page }) => {
    const stub = await openRecord(page);
    await removeIn(row(page, 'Sample notes.')).click();
    stub.me = null;
    await removeIn(sheet(page)).click();
    await expect(page.getByText(en('outLede'))).toBeVisible();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.getByText('Sample notes.')).toHaveCount(0);
  });

  test('works from the keyboard: Tab to Remove, Enter opens, Tab stays in the sheet, Escape closes', async ({ page, browserName }) => {
    const key = keys(browserName);
    const stub = await openRecord(page);
    await tab(page, 'tabM').focus();
    await page.keyboard.press(key.next);
    const remove = removeIn(row(page, 'Sample notes.'));
    await expect(remove).toBeFocused();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: en('removeH') });
    await expect(dialog.getByRole('heading', { name: en('removeH') })).toBeFocused();
    await page.keyboard.press(key.next);
    await expect(dialog.getByRole('button', { name: en('cancel') })).toBeFocused();
    await page.keyboard.press(key.next);
    await expect(removeIn(dialog)).toBeFocused();
    await page.keyboard.press(key.next);
    await expect(dialog.getByRole('button', { name: en('cancel') })).toBeFocused();
    await page.keyboard.press(key.back);
    await expect(removeIn(dialog)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toHaveCount(0);
    await expect(remove).toBeFocused();
    // Enter on the sheet's Remove takes it back.
    await page.keyboard.press('Enter');
    await expect(removeIn(dialog)).toBeVisible();
    await removeIn(dialog).focus();
    await page.keyboard.press('Enter');
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: en('addC') })).toBeFocused();
    expect(stub.writes).toEqual([{ method: 'POST', path: VISIT, body: {} }]);
  });

  for (const size of [
    { width: 390, height: 640 },
    { width: 320, height: 568 },
  ]) {
    for (const lang of ['en', 'fil'] as const) {
      test(`fits a ${size.width}×${size.height} phone in ${lang === 'en' ? 'English' : 'Filipino'}: the title wraps, Cancel and Remove keep their size and stay in view`, async ({ page }) => {
        await page.setViewportSize(size);
        const stub = await openRecord(page, lang === 'en' ? '/care' : '/fil/care');
        await removeIn(row(page, 'Sample notes.'), myCare.remove[lang]).click();
        const dialog = page.getByRole('dialog', { name: myCare.removeH[lang] });
        await expect(dialog).toHaveCSS('opacity', '1');
        await expect(dialog).toHaveCSS('transform', 'none');
        await expect(dialog.getByText(myCare.removeText[lang])).toBeVisible();
        await expect(dialog.getByText(myCare.removeFix[lang])).toBeVisible();
        const [cancel, title, remove] = await dialog.locator('.tb-sheet-head > *').evaluateAll((elements) =>
          elements.map((element) => {
            const box = element.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(element);
            const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
            return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, lines, overflows: element.scrollWidth > element.clientWidth + 1 };
          }),
        );
        expect([cancel!.lines, remove!.lines]).toEqual([1, 1]);
        expect(cancel!.right).toBeLessThanOrEqual(title!.left);
        expect(title!.right).toBeLessThanOrEqual(remove!.left);
        expect([cancel!.overflows, title!.overflows, remove!.overflows]).toEqual([false, false, false]);
        expect(cancel!.left).toBeGreaterThanOrEqual(0);
        expect(remove!.right).toBeLessThanOrEqual(size.width);
        expect(remove!.top >= 0 && remove!.bottom <= size.height, 'Remove in view').toBe(true);
        expect(await axe(page)).toEqual([]);
        await removeIn(dialog, myCare.remove[lang]).click();
        await expect(sheet(page)).toHaveCount(0);
        expect(stub.writes).toEqual([{ method: 'POST', path: VISIT, body: {} }]);
      });
    }
  }

  test('shows in Filipino: the sheet, its lines, and W2 on a failure', async ({ page }) => {
    const stub = await openRecord(page, '/fil/care');
    stub.fail.set(`POST ${RESULT}`, 503);
    await page.getByRole('button', { name: myCare.tabR.fil, exact: true }).click();
    await removeIn(row(page, 'Sample result.'), myCare.remove.fil).click();
    const dialog = page.getByRole('dialog', { name: myCare.removeH.fil });
    await expect(dialog.getByText(myCare.removeText.fil)).toBeVisible();
    await expect(dialog.getByText(myCare.removeFix.fil)).toBeVisible();
    await expect(dialog.getByRole('button', { name: myCare.cancel.fil })).toBeVisible();
    await removeIn(dialog, myCare.remove.fil).click();
    await expect(dialog.getByRole('alert')).toHaveText(myCare.eMark.fil);
    await expect(dialog).toHaveCSS('opacity', '1');
    await expect(dialog).toHaveCSS('transform', 'none');
    expect(await axe(page)).toEqual([]);
  });
});

const t = (key: keyof typeof myPatients) => myPatients[key].en;
const ANA = '/worker/patients/synthetic-patient-a';
const NOTE = `${ANA}/notes/synthetic-note-1/retract`;

/**
 * My patients with Ana's record open, holding the health worker's own note (mine), another health
 * worker's, and the stub's visit (not theirs either). On a phone the record replaces the list.
 */
async function withNotes(page: Page, path = '/care/patients', size = { width: 1280, height: 800 }): Promise<Stub> {
  const stub = await stubApi(page.context(), WORKER);
  stub.patients = sampleList();
  stub.notes = [
    { id: 'synthetic-note-1', seen_on: '2026-11-22', place: null, seen_by: 'Sample Worker', notes: 'Sample worker note.', next_visit_on: '2026-12-08', mine: true },
    { id: 'synthetic-note-2', seen_on: '2026-11-21', place: null, seen_by: 'Sample Midwife', notes: 'Sample other note.', next_visit_on: null, mine: false },
  ];
  await page.setViewportSize(size);
  await page.goto(path);
  if (size.width < 1024) await page.locator('.c-prow', { hasText: 'Sample Ana' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeVisible();
  return stub;
}

/** A note's row in Ana's record. */
const note = (page: Page, text: string) => page.locator('.c-detail .c-list > li').filter({ hasText: text });

test.describe("a health worker's Remove on their own note (MC20)", () => {
  test("shows on the health worker's own note only, described by its date line and title (T15)", async ({ page }) => {
    await withNotes(page);
    await expect(removeIn(note(page, 'Sample worker note.'))).toBeVisible();
    await expect(removeIn(note(page, 'Sample worker note.'))).toHaveAccessibleDescription(await rowName(note(page, 'Sample worker note.')));
    await expect(removeIn(note(page, 'Sample worker note.'))).toHaveAccessibleDescription(/Sample Worker$/);
    await expect(note(page, 'Sample other note.').getByRole('button')).toHaveCount(0);
    await expect(note(page, 'Sample notes.').getByRole('button')).toHaveCount(0);
    await expect(page.locator('.c-detail').getByRole('button', { name: en('remove'), exact: true })).toHaveCount(1);
    expect(await axe(page)).toEqual([]);
  });

  test('its sheet shows W80, the note as its row shows it, and W81; Cancel sends nothing and gives focus back', async ({ page }) => {
    const stub = await withNotes(page);
    const mine = note(page, 'Sample worker note.');
    await removeIn(mine).click();
    const dialog = page.getByRole('dialog', { name: t('removeH') });
    await expect(dialog.locator('.c-entry')).toHaveText((await mine.locator('.c-entry').textContent())!);
    await expect(dialog.getByText(t('removeText'))).toBeVisible();
    await expect(removeIn(dialog)).toBeVisible();
    // Once it has finished coming in: mid-fade, axe measures the contrast of half-opaque text.
    await expect(dialog).toHaveCSS('opacity', '1');
    await expect(dialog).toHaveCSS('transform', 'none');
    expect(await axe(page)).toEqual([]);
    await dialog.getByRole('button', { name: t('cancel') }).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(removeIn(mine)).toBeFocused();
    expect(stub.writes).toEqual([]);
  });

  for (const delayed of [false, true]) {
    test(`Remove takes the note back with one request; it goes, and focus is on Add a note${delayed ? ', with the reload slow' : ''}`, async ({ page }) => {
      const stub = await withNotes(page);
      if (delayed) stub.delay.set(`GET ${ANA}`, 1_500);
      await removeIn(note(page, 'Sample worker note.')).click();
      await removeIn(sheet(page)).click();
      await expect(sheet(page)).toHaveCount(0);
      await expect(note(page, 'Sample worker note.')).toHaveCount(0);
      await expect(page.getByRole('button', { name: t('noteH') })).toBeFocused();
      expect(stub.writes).toEqual([{ method: 'POST', path: NOTE, body: {} }]);
      await page.waitForTimeout(delayed ? 1_800 : 300);
      await expect(page.getByRole('button', { name: t('noteH') })).toBeFocused();
      await expect(note(page, 'Sample other note.')).toBeVisible();
    });
  }

  for (const moved of [false, true]) {
    test(`closed while the request is out, the note is still taken back, and ${moved ? 'focus the person moves on stays where they put it' : 'focus goes to Add a note'} once the record has reloaded`, async ({ page }) => {
      const stub = await withNotes(page);
      stub.delay.set(`POST ${NOTE}`, 1_000);
      const mine = note(page, 'Sample worker note.');
      await removeIn(mine).click();
      await removeIn(sheet(page)).click();
      await expect(sheet(page).locator('form')).toHaveAttribute('aria-busy', 'true');
      const reloaded = page.waitForResponse((response) => response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith(ANA));
      await page.keyboard.press('Escape');
      await expect(sheet(page)).toHaveCount(0);
      await expect(removeIn(mine)).toBeFocused();
      const stage = page.getByRole('button', { name: t('changeStage'), exact: true });
      if (moved) await stage.focus();
      await expect(mine).toHaveCount(0);
      await reloaded;
      await page.waitForTimeout(300);
      await expect(moved ? stage : page.getByRole('button', { name: t('noteH') })).toBeFocused();
      expect(stub.writes).toEqual([{ method: 'POST', path: NOTE, body: {} }]);
    });
  }

  test("a 503 keeps the sheet open with My care's W2 and the note in place; Remove again then works", async ({ page }) => {
    const stub = await withNotes(page);
    stub.fail.set(`POST ${NOTE}`, 503);
    await removeIn(note(page, 'Sample worker note.')).click();
    await removeIn(sheet(page)).click();
    await expect(sheet(page).getByRole('alert')).toHaveText(en('eMark'));
    await expect(note(page, 'Sample worker note.')).toBeVisible();
    stub.fail.delete(`POST ${NOTE}`);
    await removeIn(sheet(page)).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(note(page, 'Sample worker note.')).toHaveCount(0);
  });

  test('a 409 (taken back already) closes the sheet with no line, and the note goes', async ({ page }) => {
    const stub = await withNotes(page);
    await removeIn(note(page, 'Sample worker note.')).click();
    stub.retracted.add('synthetic-note-1');
    await removeIn(sheet(page)).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.getByText(en('eMark'))).toHaveCount(0);
    await expect(note(page, 'Sample worker note.')).toHaveCount(0);
    await expect(page.getByRole('button', { name: t('noteH') })).toBeFocused();
  });

  test('a 404 (the share stopped) closes the sheet, and the list comes back without the patient (DB22)', async ({ page }) => {
    const stub = await withNotes(page);
    await removeIn(note(page, 'Sample worker note.')).click();
    stub.patients = { ...sampleList(), counts: { all: 2, check: 0, feel: 1, ok: 1 }, patients: sampleList().patients.filter((p) => p.id !== 'synthetic-patient-a') };
    await removeIn(sheet(page)).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toHaveCount(0);
    await expect(page.getByText(en('eMark'))).toHaveCount(0);
  });

  test('a 401 shows the gate, and the sheet goes with the record', async ({ page }) => {
    const stub = await withNotes(page);
    await removeIn(note(page, 'Sample worker note.')).click();
    stub.me = null;
    await removeIn(sheet(page)).click();
    await expect(page.getByText(t('gate'))).toBeVisible();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.getByText('Sample worker note.')).toHaveCount(0);
  });

  test('works from the keyboard: Enter opens, Tab stays in the sheet, Escape closes', async ({ page, browserName }) => {
    const key = keys(browserName);
    await withNotes(page);
    const remove = removeIn(note(page, 'Sample worker note.'));
    await remove.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: t('removeH') });
    await expect(dialog.getByRole('heading', { name: t('removeH') })).toBeFocused();
    await page.keyboard.press(key.next);
    await expect(dialog.getByRole('button', { name: t('cancel') })).toBeFocused();
    await page.keyboard.press(key.next);
    await expect(removeIn(dialog)).toBeFocused();
    await page.keyboard.press(key.next);
    await expect(dialog.getByRole('button', { name: t('cancel') })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toHaveCount(0);
    await expect(remove).toBeFocused();
  });

  for (const lang of ['en', 'fil'] as const) {
    test(`fits a 320×568 phone in ${lang === 'en' ? 'English' : 'Filipino'}: Cancel and Remove keep their size and stay in view`, async ({ page }) => {
      const stub = await withNotes(page, lang === 'en' ? '/care/patients' : '/fil/care/patients', { width: 320, height: 568 });
      await removeIn(note(page, 'Sample worker note.'), myCare.remove[lang]).click();
      const dialog = page.getByRole('dialog', { name: myPatients.removeH[lang] });
      await expect(dialog).toHaveCSS('opacity', '1');
      await expect(dialog).toHaveCSS('transform', 'none');
      await expect(dialog.getByText(myPatients.removeText[lang])).toBeVisible();
      await expect(dialog.getByRole('button', { name: myPatients.cancel[lang] })).toBeVisible();
      const [cancel, title, remove] = await dialog.locator('.tb-sheet-head > *').evaluateAll((elements) =>
        elements.map((element) => {
          const box = element.getBoundingClientRect();
          return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, overflows: element.scrollWidth > element.clientWidth + 1 };
        }),
      );
      expect(cancel!.right).toBeLessThanOrEqual(title!.left);
      expect(title!.right).toBeLessThanOrEqual(remove!.left);
      expect([cancel!.overflows, title!.overflows, remove!.overflows]).toEqual([false, false, false]);
      expect(remove!.right <= 320 && remove!.top >= 0 && remove!.bottom <= 568, 'Remove in view').toBe(true);
      expect(await axe(page)).toEqual([]);
      if (lang === 'fil') {
        stub.fail.set(`POST ${NOTE}`, 503);
        await removeIn(dialog, myCare.remove.fil).click();
        await expect(dialog.getByRole('alert')).toHaveText(myCare.eMark.fil);
      } else {
        await removeIn(dialog).click();
        await expect(sheet(page)).toHaveCount(0);
        expect(stub.writes).toEqual([{ method: 'POST', path: NOTE, body: {} }]);
      }
    });
  }
});
