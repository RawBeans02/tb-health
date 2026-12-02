// My care's pages against the real Worker (MY-CARE-PLAN 8.4): the main flows end to end, run
// through `npm run test:care-real`, which starts worker/index.ts on a fresh local D1 and serves the
// care build's pages and the API at one origin, as the alpha does. No stub and no request
// interception: every /api request the pages make reaches the Worker. The privacy fixture
// (tests/e2e/care/fixtures.ts) still stops any request to another origin and checks every address,
// and the console is watched (tests/e2e/fixtures.ts); a second browser is watched the same way.
// The flows run in order, and the server's state carries over from one to the next. A flow run
// on its own (a WebKit group) first makes what the earlier ones would have, through the API
// (seed.ts). Made-up data only: +6390000008NN numbers and "Sample" names.
import { readFileSync } from 'node:fs';
import type { BrowserContext, Page } from '@playwright/test';
import { account } from '../../../src/content/account.ts';
import { careFeel, myCare } from '../../../src/content/mycare.ts';
import { myPatients } from '../../../src/content/patients.ts';
import { expect, test, watchContext } from '../care/fixtures.ts';
import { adminCookie, allowList, BASE, ensurePatient, invite, MEDICINE, PATIENT, PIN, testCode, verify, WORKER, WRONG_PIN, type Person } from './seed.ts';

// The browser notes each 401 the Worker gives: a signed-out page's GET /me, a wrong PIN, an ended session.
const EXPECTED = [/^Failed to load resource: the server responded with a status of 401/];
test.use({ expectedErrors: EXPECTED });
test.describe.configure({ mode: 'serial' });
test.skip(!BASE, 'Against the real Worker only: run with npm run test:care-real');

const a = (key: keyof typeof account) => account[key].en;
const m = (key: keyof typeof myCare) => myCare[key].en;
const p = (key: keyof typeof myPatients) => myPatients[key].en;
const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
const today = (page: Page) => page.locator('section[aria-labelledby="today-h"]');
const feeling = (page: Page) => page.locator('section[aria-labelledby="feel-h"]');
const shareCard = (page: Page) => page.locator('section', { has: page.getByRole('heading', { level: 2, name: m('shareH') }) });
const AGREED = 'Sample agreement real';

/** Next, then the next step's heading has focus. */
async function next(page: Page, heading: string) {
  await page.getByRole('button', { name: a('next') }).click();
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeFocused();
}

/** Sign-up's five steps on the account page, with the test code (T18), the PIN and both ticks. */
async function signUp(page: Page, person: Person, invitation?: string) {
  await page.goto('/care/account');
  await expect(h1(page)).toHaveText(a('h1_1'));
  if (invitation) await page.getByRole('radio', { name: new RegExp(a('rDoctor')) }).click();
  await page.getByLabel(a('name')).fill(person.name);
  if (invitation) await page.getByLabel(a('invite')).fill(invitation);
  await next(page, a('h1_2'));
  await page.getByLabel(a('phone')).fill(person.typed);
  await next(page, a('h1_3'));
  await page.getByLabel(a('otp')).fill(testCode());
  await next(page, a('h1_4'));
  await page.getByLabel(a('pin')).fill(PIN);
  await next(page, a('h1_5'));
  await page.getByRole('checkbox', { name: a('consent') }).click();
  await page.getByRole('checkbox', { name: a('adult') }).click();
  await page.getByRole('button', { name: a('create') }).click();
}

/**
 * The log-in form, as a person types it; resolves with the Worker's answer to POST /auth/login. A
 * refusal's body too: after a success the page has gone on to My care, and the body with it.
 */
async function logIn(page: Page, typed: string, pin = PIN) {
  await page.goto('/care/account#login');
  await expect(h1(page)).toHaveText(a('h1Login'));
  await page.getByLabel(a('phone')).fill(typed);
  await page.getByLabel(a('pin')).fill(pin);
  const answer = page.waitForResponse((response) => response.url().endsWith('/api/v1/auth/login'));
  await page.locator('form').getByRole('button', { name: a('login') }).click();
  const response = await answer;
  return { status: response.status(), body: response.status() === 200 ? null : await response.text() };
}

/** A patient logged in from the page, on My care with their record. */
async function patientIn(page: Page) {
  expect((await logIn(page, PATIENT.typed)).status).toBe(200);
  await expect(page).toHaveURL(/\/care$/);
  await expect(today(page)).toBeVisible();
}

/** Nothing on the device but the language (P:840; T11): the session cookie is HttpOnly, so the page can't read it either. */
async function nothingStored(page: Page) {
  const stored = await page.evaluate(async () => ({
    local: Object.keys(localStorage).filter((key) => key !== 'tbph-lang'),
    session: Object.keys(sessionStorage),
    databases: ((await indexedDB.databases?.()) ?? []).map((db) => db.name),
    cookies: document.cookie,
  }));
  expect(stored).toEqual({ local: [], session: [], databases: [], cookies: '' });
}

/**
 * Another browser, signed in separately, watched as the test's own is (tests/e2e/fixtures.ts and
 * care/fixtures.ts): no request to another origin, no private value in an address, no console
 * error but the expected 401s, and no uncaught error.
 */
async function secondBrowser(context: BrowserContext): Promise<{ page: Page; problems: () => string[] }> {
  const addresses = await watchContext(context, new URL(BASE).origin);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !EXPECTED.some((pattern) => pattern.test(message.text()))) errors.push(`console: ${message.text()}`);
  });
  // As tests/e2e/fixtures.ts: a page transition the browser skips on a quick navigation (a
  // log-in's location.assign) is thrown with no page code involved; any other uncaught error counts.
  page.on('pageerror', (error) => {
    if (!/^Transition was aborted because of invalid state\b/.test(error.message)) errors.push(`uncaught: ${error.message}`);
  });
  return { page, problems: () => [...addresses(), ...errors] };
}

test.describe("My care's pages against the real Worker (MY-CARE-PLAN 8.4)", () => {
  test('1. a patient signs up with the test code and a PIN, adds a medicine, marks the dose, saves How I feel, logs out and back in, and sees it all', async ({ page, context }) => {
    await allowList(await adminCookie(), PATIENT.phone);
    await signUp(page, PATIENT);
    await expect(page).toHaveURL(/\/care$/);
    await expect(today(page).getByText(m('noMeds'))).toBeVisible();
    // The session is the Worker's own cookie (review TB-R10), which the page can't read.
    const cookies = (await context.cookies()).map(({ name, httpOnly, secure, sameSite, path }) => ({ name, httpOnly, secure, sameSite, path }));
    expect(cookies).toEqual([{ name: '__Host-tbph.session_token', httpOnly: true, secure: true, sameSite: 'Strict', path: '/' }]);

    await today(page).getByRole('button', { name: m('addM') }).click();
    let sheet = page.getByRole('dialog');
    await sheet.getByLabel(m('fMed')).fill(MEDICINE.name);
    await sheet.getByLabel(m('fAmount')).fill(MEDICINE.amount);
    await expect(sheet.getByLabel(m('fTime'))).toHaveValue(MEDICINE.time);
    await sheet.getByRole('button', { name: m('save') }).click();
    await expect(sheet).toHaveCount(0);
    await expect(today(page).locator('.c-name')).toHaveText([MEDICINE.name]);
    await today(page).getByRole('button', { name: m('take') }).click();
    await expect(today(page).locator('.c-taken-at')).toHaveText(new RegExp(`^${m('takenAt').replace('{t}', '')}\\d`));

    await feeling(page).getByRole('button', { name: m('feelAdd') }).click();
    sheet = page.getByRole('dialog');
    await sheet.getByRole('checkbox', { name: careFeel.fine.en }).click();
    await sheet.getByRole('button', { name: m('save') }).click();
    await expect(sheet).toHaveCount(0);
    await expect(feeling(page).locator('.c-body')).toHaveText(careFeel.fine.en);

    await page.getByRole('button', { name: m('logout') }).click();
    await expect(page.getByText(m('outLede'))).toBeVisible();
    await expect(page.getByText(MEDICINE.name)).toHaveCount(0);
    expect(await context.cookies()).toEqual([]);

    await patientIn(page);
    await expect(today(page).locator('.c-name')).toHaveText([MEDICINE.name]);
    await expect(today(page).locator('.c-taken-at')).toHaveText(new RegExp(`^${m('takenAt').replace('{t}', '')}\\d`));
    await expect(feeling(page).locator('.c-body')).toHaveText(careFeel.fine.en);
    await nothingStored(page);
  });

  test("2. a health worker signs up with an invitation and the admin verifies them; the patient shares with the worker's code; the worker sees them, opens the record and logs a check-in", async ({ page, browser }) => {
    const admin = await adminCookie();
    await ensurePatient(admin);
    const invitation = await invite(admin, WORKER);
    await signUp(page, WORKER, invitation);
    // Not verified yet: the signed-in panel, with no way to My patients (T5).
    await expect(h1(page)).toHaveText(a('signedH'));
    await expect(page.getByRole('link', { name: a('goDoctor') })).toHaveCount(0);

    // The admin checks the name and facility, then verifies (RUNBOOK 3; care-admin.mjs verify).
    await verify(admin, WORKER);
    await page.reload();
    await page.getByRole('link', { name: a('goDoctor') }).click();
    await expect(page).toHaveURL(/\/care\/patients$/);
    await page.getByRole('button', { name: p('addPatient') }).click();
    const mine = page.getByRole('dialog', { name: p('addPatient') });
    const code = ((await mine.locator('.c-codebig').textContent()) ?? '').trim();
    expect(code).toMatch(/^TBPH-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    await mine.getByRole('button', { name: p('close') }).click();
    await expect(mine).toHaveCount(0);

    // The patient, in another browser, types the worker's code, sees who it names, and shares.
    const other = await browser.newContext({ baseURL: BASE });
    try {
      const patient = await secondBrowser(other);
      await patientIn(patient.page);
      await shareCard(patient.page).getByRole('button', { name: m('shareCode') }).click();
      const sheet = patient.page.getByRole('dialog', { name: m('shareCode') });
      await sheet.getByLabel(m('codeLabel')).fill(code);
      await sheet.getByRole('button', { name: m('save') }).click();
      await expect(sheet.locator('.c-name')).toHaveText(WORKER.name);
      await expect(sheet.getByText('Bangued Rural Health Unit')).toBeVisible();
      await sheet.getByRole('button', { name: m('shareConfirm') }).click();
      await expect(sheet).toHaveCount(0);
      await expect(shareCard(patient.page).locator('.c-share-name')).toHaveText([WORKER.name]);
      expect(patient.problems()).toEqual([]);
    } finally {
      await other.close();
    }

    // The worker: the patient in My patients, their record with the medicine, and a check-in.
    await page.reload();
    await page.locator('.c-prow', { hasText: PATIENT.name }).click();
    await expect(page.getByRole('heading', { level: 2, name: PATIENT.name })).toBeVisible();
    await expect(page.getByText(MEDICINE.name).first()).toBeVisible();
    await page.getByRole('button', { name: p('followBtn') }).click();
    const follow = page.getByRole('dialog', { name: p('followBtn') });
    await follow.getByLabel(p('fHow')).selectOption('text');
    await follow.getByLabel(p('fFollowNote')).fill(AGREED);
    await follow.getByRole('button', { name: p('save') }).click();
    await expect(follow).toHaveCount(0);
    await expect(page.getByText(AGREED, { exact: true })).toBeVisible();
    // Kept by the Worker: there after a reload too.
    await page.reload();
    await page.locator('.c-prow', { hasText: PATIENT.name }).click();
    await expect(page.getByText(AGREED, { exact: true })).toBeVisible();
    await nothingStored(page);
  });

  test('3. the patient downloads their data with the PIN, and the file holds their medicine; a wrong PIN shows W70', async ({ page }) => {
    await ensurePatient(await adminCookie());
    await patientIn(page);
    await page.goto('/care/account');
    await expect(h1(page)).toHaveText(a('signedH'));
    await page.getByRole('button', { name: a('dataDownload') }).click();
    const sheet = page.getByRole('dialog', { name: a('dataDownload') });
    await sheet.getByLabel(a('pin')).fill(WRONG_PIN);
    await sheet.getByRole('button', { name: a('dataDownload') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(a('ePinWrong'));
    await sheet.getByLabel(a('pin')).fill(PIN);
    const download = page.waitForEvent('download');
    await sheet.getByRole('button', { name: a('dataDownload') }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^tb-ph-my-care-\d{4}-\d{2}-\d{2}\.json$/);
    const data = JSON.parse(readFileSync(await file.path(), 'utf8'));
    expect(data).toMatchObject({ format: 'tb-ph-my-care', account: { role: 'patient', display_name: PATIENT.name } });
    expect(data.record.medicines).toEqual([expect.objectContaining({ name: MEDICINE.name, times: [MEDICINE.time] })]);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('4. Log out everywhere: of two browsers signed in as the patient, one logs out everywhere with the PIN, and the other is signed out on its next load', async ({ page, browser }) => {
    await ensurePatient(await adminCookie());
    const other = await browser.newContext({ baseURL: BASE });
    try {
      const second = await secondBrowser(other);
      await patientIn(second.page);
      await patientIn(page);
      await page.goto('/care/account');
      await page.getByRole('button', { name: a('logoutAll'), exact: true }).click();
      const sheet = page.getByRole('dialog', { name: a('logoutAllH') });
      await sheet.getByLabel(a('pin')).fill(PIN);
      await sheet.getByRole('button', { name: a('logoutAll'), exact: true }).click();
      // This page: the log-in form, as after Log out.
      await expect(h1(page)).toHaveText(a('h1Login'));
      await expect(page.getByRole('dialog')).toHaveCount(0);
      // The other browser still shows My care until its next load, which finds its session gone.
      await expect(today(second.page).locator('.c-name')).toHaveText([MEDICINE.name]);
      await second.page.reload();
      await expect(second.page.getByText(m('outLede'))).toBeVisible();
      await expect(second.page.getByText(MEDICINE.name)).toHaveCount(0);
      expect(second.problems()).toEqual([]);
    } finally {
      await other.close();
    }
  });

  test('5. the patient deletes their account with the PIN; logging in again with that number and PIN then fails as an unknown number does', async ({ page }) => {
    await ensurePatient(await adminCookie());
    await patientIn(page);
    await page.goto('/care/account');
    await page.getByRole('button', { name: a('dataDelete') }).click();
    const sheet = page.getByRole('dialog', { name: a('deleteH') });
    await sheet.getByLabel(a('pin')).fill(PIN);
    await sheet.getByRole('button', { name: a('dataDelete') }).click();
    await expect(h1(page)).toHaveText(a('h1Login'));
    await expect(page.getByText(a('deleted'))).toBeVisible();

    // The deleted number with its PIN, then a number that never had an account (T20): the same answer and the same line.
    const deleted = await logIn(page, PATIENT.typed);
    const deletedLine = await page.getByRole('alert').textContent();
    const unknown = await logIn(page, '0900 000 0808');
    expect(deleted.status).toBe(401);
    expect(deleted).toEqual(unknown);
    await expect(page.getByRole('alert')).toHaveText(deletedLine ?? '');
    await expect(page.locator('[role="alert"][data-error="eLogin"]')).toHaveCount(1);
  });
});
