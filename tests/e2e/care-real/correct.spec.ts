// Correcting an entry against the real Worker (MC20; MY-CARE-PLAN 8.4, T15), through
// `npm run test:care-real`, as flows.spec.ts runs: no stub and no request interception. A patient
// removes a result they typed wrong and adds it again; the health worker they share with sees only
// the right one, and removes a note of their own; the patient's download still holds both removed
// entries, marked. Its own made-up patient and health worker (seed.ts), put in through the API, so
// the file runs alone in a WebKit group too. Made-up data only: +6390000008NN numbers, "Sample" text.
import { readFileSync } from 'node:fs';
import type { BrowserContext, Page } from '@playwright/test';
import { account } from '../../../src/content/account.ts';
import { myCare } from '../../../src/content/mycare.ts';
import { myPatients } from '../../../src/content/patients.ts';
import { expect, test, watchContext } from '../care/fixtures.ts';
import { watchPage } from '../fixtures.ts';
import { adminCookie, BASE, CORRECT_PATIENT, CORRECT_WORKER, patientSession, PIN, share, workerSession, type Person } from './seed.ts';

// The browser notes each 401 the Worker gives: the account page's GET /me before the log-in.
const EXPECTED = [/^Failed to load resource: the server responded with a status of 401/];
test.use({ expectedErrors: EXPECTED });
test.skip(!BASE, 'Against the real Worker only: run with npm run test:care-real');

const a = (key: keyof typeof account) => account[key].en;
const m = (key: keyof typeof myCare) => myCare[key].en;
const p = (key: keyof typeof myPatients) => myPatients[key].en;
const WRONG = 'Sample result typed wrong';
const RIGHT = 'Sample result typed right';
const NOTE = 'Sample note to take back';

/** The log-in form, as a person types it, on to their page. */
async function logIn(page: Page, person: Person, landing: RegExp) {
  await page.goto('/care/account#login');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(a('h1Login'));
  await page.getByLabel(a('phone')).fill(person.typed);
  await page.getByLabel(a('pin')).fill(PIN);
  await page.locator('form').getByRole('button', { name: a('login') }).click();
  await expect(page).toHaveURL(landing);
}

/** Another browser, watched as the test's own is, by the same code as flows.spec.ts's secondBrowser. */
async function secondBrowser(context: BrowserContext, browserName: string): Promise<{ page: Page; problems: () => string[] }> {
  const addresses = await watchContext(context, new URL(BASE).origin);
  const page = await context.newPage();
  const errors = await watchPage(page, EXPECTED, browserName);
  return { page, problems: () => [...addresses(), ...errors] };
}

const records = (page: Page) => page.locator('section[aria-labelledby="rec-h"]');
const entry = (page: Page, text: string) => records(page).locator('.c-list > li').filter({ hasText: text });

test("a patient removes a result typed wrong and adds it again; the health worker sees only the right one and removes their own note; the patient's download keeps both, marked (T15)", async ({ page, browser, browserName }) => {
  const admin = await adminCookie();
  const patientCookie = await patientSession(admin, CORRECT_PATIENT);
  await share(patientCookie, await workerSession(admin, CORRECT_WORKER));

  // The patient: a result typed wrong, removed through its sheet, and the right one added.
  await logIn(page, CORRECT_PATIENT, /\/care$/);
  await records(page).getByRole('button', { name: m('tabR'), exact: true }).click();
  for (const text of [WRONG, RIGHT]) {
    if (text === RIGHT) {
      await entry(page, WRONG).getByRole('button', { name: m('remove'), exact: true }).click();
      const confirm = page.getByRole('dialog', { name: m('removeH') });
      await expect(confirm.getByText(WRONG)).toBeVisible();
      await expect(confirm.getByText(m('removeText'))).toBeVisible();
      await confirm.getByRole('button', { name: m('remove'), exact: true }).click();
      await expect(confirm).toHaveCount(0);
      await expect(entry(page, WRONG)).toHaveCount(0);
      await expect(page.getByRole('button', { name: m('addR') })).toBeFocused();
    }
    await page.getByRole('button', { name: m('addR') }).click();
    const sheet = page.getByRole('dialog', { name: m('addR') });
    await sheet.getByLabel(m('fResult')).fill(text);
    await sheet.getByRole('button', { name: m('save') }).click();
    await expect(sheet).toHaveCount(0);
    await expect(entry(page, text)).toBeVisible();
  }

  // The health worker, in another browser: only the right result; a note of their own, removed.
  const other = await browser.newContext({ baseURL: BASE });
  try {
    const worker = await secondBrowser(other, browserName);
    await logIn(worker.page, CORRECT_WORKER, /\/care\/patients$/);
    await worker.page.locator('.c-prow', { hasText: CORRECT_PATIENT.name }).click();
    await expect(worker.page.getByRole('heading', { level: 2, name: CORRECT_PATIENT.name })).toBeVisible();
    await expect(worker.page.getByText(RIGHT)).toBeVisible();
    await expect(worker.page.getByText(WRONG)).toHaveCount(0);
    await worker.page.getByRole('button', { name: p('noteH') }).click();
    const sheet = worker.page.getByRole('dialog', { name: p('noteH') });
    await sheet.getByLabel(p('fNotes')).fill(NOTE);
    await sheet.getByRole('button', { name: p('save') }).click();
    await expect(sheet).toHaveCount(0);
    const note = worker.page.locator('.c-detail .c-list > li').filter({ hasText: NOTE });
    await note.getByRole('button', { name: m('remove'), exact: true }).click();
    const confirm = worker.page.getByRole('dialog', { name: p('removeH') });
    await expect(confirm.getByText(p('removeText'))).toBeVisible();
    await confirm.getByRole('button', { name: m('remove'), exact: true }).click();
    await expect(confirm).toHaveCount(0);
    await expect(note).toHaveCount(0);
    await expect(worker.page.getByRole('button', { name: p('noteH') })).toBeFocused();
    // Kept by the Worker: gone after a reload too.
    await worker.page.reload();
    await worker.page.locator('.c-prow', { hasText: CORRECT_PATIENT.name }).click();
    await expect(worker.page.getByText(RIGHT)).toBeVisible();
    await expect(worker.page.getByText(NOTE)).toHaveCount(0);
    expect(worker.problems()).toEqual([]);
  } finally {
    await other.close();
  }

  // The patient: the note isn't in Visits, and the download holds both removed entries, marked.
  const visits = page.waitForResponse((response) => response.url().includes('/api/v1/care/records?kind=visits') && response.ok());
  await page.reload();
  await visits;
  await expect(records(page).getByText(m('empty'))).toBeVisible();
  await expect(page.getByText(NOTE)).toHaveCount(0);
  await page.goto('/care/account');
  await page.getByRole('button', { name: a('dataDownload') }).click();
  const sheet = page.getByRole('dialog', { name: a('dataDownload') });
  await sheet.getByLabel(a('pin')).fill(PIN);
  const download = page.waitForEvent('download');
  await sheet.getByRole('button', { name: a('dataDownload') }).click();
  const data = JSON.parse(readFileSync(await (await download).path(), 'utf8'));
  const byText = (rows: { text?: string; notes?: string; retracted_at: string | null }[], text: string) => rows.filter((row) => (row.text ?? row.notes) === text).map((row) => row.retracted_at !== null);
  expect([byText(data.record.results, WRONG), byText(data.record.results, RIGHT), byText(data.record.consultations, NOTE)]).toEqual([[true], [false], [true]]);
});
