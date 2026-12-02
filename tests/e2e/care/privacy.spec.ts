// Phase E's section on the account page (MC9): download my data and delete my account, each with
// the PIN again (MC14; review TB-R17), against the stub API (api.ts). Made-up names and numbers only.
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { account } from '../../../src/content/account.ts';
import { myCare } from '../../../src/content/mycare.ts';
import { INACTIVE_MONTHS, SESSION_IDLE_MS, SESSION_REFRESH_MS } from '../../../src/lib/care/limits.ts';
import { expect, test } from './fixtures.ts';
import { ADMIN, PATIENT, PIN, stubApi, WORKER } from './api.ts';

// The browser notes each refused answer the stub gives: the wrong PIN's 401, the lock's 429 and the failing download's 503.
test.use({ expectedErrors: [/^Failed to load resource: the server responded with a status of (401|429|503)/] });

const a = (key: keyof typeof account) => account[key].en;
const months = (line: string) => line.replace('{months}', String(INACTIVE_MONTHS));

/** WCAG 2.2 AA rules, as axe tags them (qa.spec.ts), once the page's animations have ended. */
async function axe(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(', ')}`);
}

test.describe("the account page's data section (phase E, MC9)", () => {
  test('a patient sees the section and the inactive-account line, and downloads the export as a JSON file with their PIN', async ({ page }) => {
    const stub = await stubApi(page.context(), PATIENT);
    await page.goto('/care/account');
    await expect(page.getByRole('heading', { level: 2, name: a('dataH') })).toBeVisible();
    await expect(page.getByText(months(a('dataInactive')))).toBeVisible();
    await page.getByRole('button', { name: a('dataDownload') }).click();
    // The download sheet (MC14): W63's title and button, W72, the PIN field and W73.
    const sheet = page.getByRole('dialog', { name: a('dataDownload') });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText(a('downloadAsk'))).toBeVisible();
    await expect(sheet.getByText(a('downloadNote'))).toBeVisible();
    expect(stub.writes.filter((write) => write.path === '/me/export')).toEqual([]);
    expect(await axe(page)).toEqual([]);
    await sheet.getByLabel(a('pin')).fill(PIN);
    const download = page.waitForEvent('download');
    await sheet.getByRole('button', { name: a('dataDownload') }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^tb-ph-my-care-\d{4}-\d{2}-\d{2}\.json$/);
    expect(JSON.parse(readFileSync(await file.path(), 'utf8'))).toMatchObject({ format: 'tb-ph-my-care', account: { role: 'patient' } });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(stub.writes.filter((write) => write.path === '/me/export')).toEqual([{ method: 'POST', path: '/me/export', body: { pin: PIN } }]);
  });

  test('the download sheet refuses a wrong PIN and a short one with their lines, and keeps the sheet open (review TB-R17)', async ({ page }) => {
    const stub = await stubApi(page.context(), PATIENT);
    await page.goto('/care/account');
    await page.getByRole('button', { name: a('dataDownload') }).click();
    const sheet = page.getByRole('dialog', { name: a('dataDownload') });
    await sheet.getByLabel(a('pin')).fill('123');
    await sheet.getByRole('button', { name: a('dataDownload') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(a('ePin'));
    expect(stub.writes.filter((write) => write.path === '/me/export')).toEqual([]);
    await sheet.getByLabel(a('pin')).fill('000000');
    await sheet.getByRole('button', { name: a('dataDownload') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(a('ePinWrong'));
    await expect(sheet).toBeVisible();
    stub.reply.set('/me/export', { status: 429, body: { error: { code: 'locked' } }, headers: { 'Retry-After': '600' } });
    await sheet.getByRole('button', { name: a('dataDownload') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(a('eLocked').replace('{minutes}', '10'));
    await sheet.getByRole('button', { name: myCare.cancel.en }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('a wrong PIN keeps the sheet open with its line; the right PIN deletes the account and says so', async ({ page }) => {
    const stub = await stubApi(page.context(), PATIENT);
    await page.goto('/care/account');
    await page.getByRole('button', { name: a('dataDelete') }).click();
    const sheet = page.getByRole('dialog', { name: a('deleteH') });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText(a('deletePatient'))).toBeVisible();
    await expect(sheet.getByText(a('deleteFirst'))).toBeVisible();
    await expect(sheet.getByRole('button', { name: a('dataDownload') })).toBeVisible();
    await sheet.getByLabel(a('pin')).fill('000000');
    await sheet.getByRole('button', { name: a('dataDelete') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(a('ePinWrong'));
    expect(await axe(page)).toEqual([]);
    await sheet.getByLabel(a('pin')).fill(PIN);
    await sheet.getByRole('button', { name: a('dataDelete') }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(a('h1Login'));
    await expect(page.getByText(a('deleted'))).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(stub.writes.filter((write) => write.path === '/me/delete').length).toBe(2);
  });

  test("the delete sheet's download takes the PIN typed in that sheet, and the sheet stays open", async ({ page }) => {
    const stub = await stubApi(page.context(), PATIENT);
    await page.goto('/care/account');
    await page.getByRole('button', { name: a('dataDelete') }).click();
    const sheet = page.getByRole('dialog', { name: a('deleteH') });
    await sheet.getByRole('button', { name: a('dataDownload') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(a('ePin'));
    await sheet.getByLabel(a('pin')).fill(PIN);
    const download = page.waitForEvent('download');
    await sheet.getByRole('button', { name: a('dataDownload') }).click();
    expect((await download).suggestedFilename()).toMatch(/^tb-ph-my-care-\d{4}-\d{2}-\d{2}\.json$/);
    await expect(sheet).toBeVisible();
    expect(stub.writes.filter((write) => write.path === '/me/export')).toEqual([{ method: 'POST', path: '/me/export', body: { pin: PIN } }]);
    expect(stub.writes.filter((write) => write.path === '/me/delete')).toEqual([]);
  });

  test("a health worker's sheet says what stays in patients' records, and Cancel closes it", async ({ page }) => {
    await stubApi(page.context(), WORKER);
    await page.goto('/care/account');
    await expect(page.getByText(months(a('dataInactive')))).toHaveCount(0);
    await page.getByRole('button', { name: a('dataDelete') }).click();
    const sheet = page.getByRole('dialog', { name: a('deleteH') });
    await expect(sheet.getByText(a('deleteWorker'))).toBeVisible();
    await sheet.getByRole('button', { name: myCare.cancel.en }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('an admin can download with their PIN, and has no delete button', async ({ page }) => {
    await stubApi(page.context(), ADMIN);
    await page.goto('/care/account');
    await expect(page.getByRole('button', { name: a('dataDelete') })).toHaveCount(0);
    await page.getByRole('button', { name: a('dataDownload') }).click();
    const sheet = page.getByRole('dialog', { name: a('dataDownload') });
    await sheet.getByLabel(a('pin')).fill(PIN);
    const download = page.waitForEvent('download');
    await sheet.getByRole('button', { name: a('dataDownload') }).click();
    expect(JSON.parse(readFileSync(await (await download).path(), 'utf8'))).toMatchObject({ account: { role: 'admin' } });
  });

  // Nothing typed stays (T12): a sheet's PIN goes when the sheet closes and when the session ends,
  // as the log-in PIN does. Another PIN than the log-in's, so a field holding it can only be the sheet's.
  const SHEET_PIN = '246810';

  test("Cancel forgets the sheet's PIN: its field is empty while the sheet slides out", async ({ page }) => {
    await page.clock.install();
    await stubApi(page.context(), PATIENT);
    await page.goto('/care/account');
    await page.getByRole('button', { name: a('dataDownload') }).click();
    const sheet = page.getByRole('dialog', { name: a('dataDownload') });
    await sheet.getByLabel(a('pin')).fill(SHEET_PIN);
    // The slide-out ends on a timer, which waits for the page's clock: the closing sheet stays to be read.
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    await sheet.getByRole('button', { name: myCare.cancel.en }).click();
    await expect(sheet.getByLabel(a('pin'))).toHaveValue('');
    await page.clock.runFor(1000);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test("a session that ends under an open sheet takes its PIN: after a restore finds no session and a log-in, no field holds it", async ({ page }) => {
    const stub = await stubApi(page.context(), ADMIN);
    stub.loginAs = ADMIN;
    await page.goto('/care/account');
    await page.getByRole('button', { name: a('dataDownload') }).click();
    await page.getByRole('dialog', { name: a('dataDownload') }).getByLabel(a('pin')).fill(SHEET_PIN);
    // The session ends elsewhere, and the browser restores this page from memory (P:846).
    stub.me = null;
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(a('h1_1'));
    // An admin's log-in stays on the account page.
    await page.getByRole('group', { name: a('modeAria') }).getByRole('button', { name: a('segLogin') }).click();
    await page.getByLabel(a('phone')).fill('0900 000 0009');
    await page.getByLabel(a('pin')).fill(PIN);
    await page.locator('form').getByRole('button', { name: a('login') }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(a('signedH'));
    expect(await page.locator('input').evaluateAll((fields) => fields.map((field) => (field as HTMLInputElement).value))).not.toContain(SHEET_PIN);
  });

  test('a download that fails says so in its sheet', async ({ page }) => {
    const stub = await stubApi(page.context(), PATIENT);
    stub.fail.set('/me/export', 503);
    await page.goto('/care/account');
    await page.getByRole('button', { name: a('dataDownload') }).click();
    const sheet = page.getByRole('dialog', { name: a('dataDownload') });
    await sheet.getByLabel(a('pin')).fill(PIN);
    await sheet.getByRole('button', { name: a('dataDownload') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(a('eUnavailable'));
  });

  test('the Filipino page has the Filipino lines', async ({ page }) => {
    await stubApi(page.context(), PATIENT);
    await page.goto('/fil/care/account');
    await expect(page.getByRole('heading', { level: 2, name: account.dataH.fil })).toBeVisible();
    await expect(page.getByText(months(account.dataInactive.fil))).toBeVisible();
    await expect(page.getByRole('button', { name: account.dataDelete.fil })).toBeVisible();
    await page.getByRole('button', { name: account.dataDownload.fil }).click();
    const sheet = page.getByRole('dialog', { name: account.dataDownload.fil });
    await expect(sheet.getByText(account.downloadAsk.fil)).toBeVisible();
    await expect(sheet.getByText(account.downloadNote.fil)).toBeVisible();
  });
});

// No sheet survives the end of a session (T12): however the account page signs out, an open sheet
// goes at once, so the next log-in starts with none open. An admin, whose log-in stays on the
// account page, as an unverified health worker's does; a patient's goes on to My care.
test.describe('no sheet survives the end of a session (T12)', () => {
  /** The admin's account page, signed in, with the download sheet open. */
  async function sheetOpen(page: Page) {
    const stub = await stubApi(page.context(), ADMIN);
    stub.loginAs = ADMIN;
    await page.goto('/care/account');
    await page.getByRole('button', { name: a('dataDownload') }).click();
    await expect(page.getByRole('dialog', { name: a('dataDownload') })).toBeVisible();
    return stub;
  }

  /** The log-in form again, then the admin logs in: the signed-in panel, and no sheet. */
  async function logInAgain(page: Page) {
    if ((await page.getByRole('heading', { level: 1 }).textContent()) !== a('h1Login')) {
      await page.getByRole('group', { name: a('modeAria') }).getByRole('button', { name: a('segLogin') }).click();
    }
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(a('h1Login'));
    await page.getByLabel(a('phone')).fill('0900 000 0009');
    await page.getByLabel(a('pin')).fill(PIN);
    await page.locator('form').getByRole('button', { name: a('login') }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(a('signedH'));
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: a('dataDownload') })).toBeVisible();
  }

  test('a restore that finds no session (GET /me answers 401): no sheet, then or after the next log-in', async ({ page }) => {
    const stub = await sheetOpen(page);
    // The session ends elsewhere, and the browser restores this page from memory (P:846).
    stub.me = null;
    const asked = page.waitForResponse('**/api/v1/me');
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    expect((await asked).status()).toBe(401);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(a('h1_1'));
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await logInAgain(page);
  });

  test('Log out whose answer comes after a sheet opened: no sheet, then or after the next log-in', async ({ page }) => {
    const stub = await stubApi(page.context(), ADMIN);
    stub.loginAs = ADMIN;
    stub.delay.set('POST /auth/logout', 3000);
    await page.goto('/care/account');
    await page.getByRole('button', { name: a('logout'), exact: true }).click();
    // While Log out waits for its answer, the download sheet opens.
    await page.getByRole('button', { name: a('dataDownload') }).click();
    await expect(page.getByRole('dialog', { name: a('dataDownload') })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(a('h1Login'));
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await logInAgain(page);
  });

  test("the sheet's own request answers 401 (the session has ended): no sheet, then or after the next log-in", async ({ page }) => {
    const stub = await sheetOpen(page);
    stub.me = null;
    const sheet = page.getByRole('dialog', { name: a('dataDownload') });
    await sheet.getByLabel(a('pin')).fill(PIN);
    await sheet.getByRole('button', { name: a('dataDownload') }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(a('h1Login'));
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await logInAgain(page);
  });

  test('the idle limit passes with the sheet open: no sheet, then or after the next log-in', async ({ page }) => {
    await page.clock.install();
    await sheetOpen(page);
    // An admin's page clears its idle limit, less the library's refresh, after the API's last answer (src/lib/care/idle.ts).
    await page.clock.fastForward(SESSION_IDLE_MS.admin - SESSION_REFRESH_MS + 60_000);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(a('h1Login'));
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // The signed-out form gives its heading focus after its next frame, which waits for the page's
    // clock: that clock runs first, or the frame could take focus from the number being typed.
    await page.clock.runFor(1_000);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await logInAgain(page);
  });
});
