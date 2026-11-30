// A signed-in page left open clears itself once its role's idle limit has passed since the API
// last gave it an answer that shows a live session (MY-CARE-PLAN T3, T12; review TB-R18): on a
// timer, when it comes back into view or takes focus, and when the browser restores it from memory.
// It shows its own signed-out state, as on a 401, and asks the server nothing, since any request
// could keep the session alive. The page's clock is the test's (page.clock); the API is the stub's
// (api.ts). Made-up data only.
import type { Page } from '@playwright/test';
import { account } from '../../../src/content/account.ts';
import { myCare } from '../../../src/content/mycare.ts';
import { myPatients } from '../../../src/content/patients.ts';
import { SESSION_IDLE_MS, SESSION_REFRESH_MS } from '../../../src/lib/care/limits.ts';
import { expect, test } from './fixtures.ts';
import { ADMIN, PATIENT, PATIENT_CODES, PIN, sampleList, stubApi, WORKER } from './api.ts';

/** How long after the API's last answer a role's page clears: its idle limit less the library's refresh interval (src/lib/care/idle.ts). */
const clearsAfter = (role: keyof typeof SESSION_IDLE_MS) => SESSION_IDLE_MS[role] - SESSION_REFRESH_MS;
const MINUTE = 60_000;
const NAMES = ['Sample Ana', 'Sample Ben', 'Sample Cora'];

/** Every request the page sends to the API from now on, as "METHOD /path". */
function apiRequests(page: Page): string[] {
  const sent: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/')) sent.push(`${request.method()} ${url.pathname}`);
  });
  return sent;
}

/** The page goes out of view, or comes back, as when a phone sleeps or another app comes up. */
async function setVisible(page: Page, visible: boolean) {
  await page.evaluate((shown) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (shown ? 'visible' : 'hidden') });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => !shown });
    document.dispatchEvent(new Event('visibilitychange'));
  }, visible);
}

/** The page's clock moves on by `ms` with no timer run, as for a phone that slept. */
async function jump(page: Page, ms: number) {
  const now = await page.evaluate(() => Date.now());
  await page.clock.setSystemTime(now + ms);
}

/** A moment for anything the page would send to go, before checking that nothing went. */
const settle = (page: Page) => page.waitForTimeout(500);

/** My care as the sample patient, once the record, the name, the month and the records have all landed. */
async function openCare(page: Page) {
  const stub = await stubApi(page.context(), PATIENT);
  await page.clock.install();
  await page.goto('/care');
  await expect(page.getByText('Hello, Sample Patient')).toBeVisible();
  await expect(page.getByText('Sample tablet').first()).toBeVisible();
  await expect(page.locator('.c-cal')).toBeVisible();
  await expect(page.locator('.c-entry').first()).toBeVisible();
  return stub;
}

test.describe('My patients, as a health worker: 8 hours idle (T12; review TB-R18)', () => {
  /** The list with three patients, and the first one's record beside it (DR:309). */
  async function openList(page: Page) {
    const stub = await stubApi(page.context(), WORKER);
    stub.patients = sampleList();
    await page.clock.install();
    await page.goto('/care/patients');
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeVisible();
    for (const name of NAMES) await expect(page.getByText(name).first()).toBeVisible();
    return stub;
  }

  /** The gate, as after a 401, and no patient's name anywhere. */
  async function noPatientLeft(page: Page) {
    await expect(page.getByText(myPatients.gate.en)).toBeVisible();
    for (const name of NAMES) await expect(page.getByText(name)).toHaveCount(0);
  }

  test('clears the list and the record on a timer once the limit has passed, asking the server nothing', async ({ page }) => {
    await openList(page);
    const sent = apiRequests(page);
    await page.clock.fastForward(clearsAfter('worker') - MINUTE);
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeVisible();
    await page.clock.fastForward(2 * MINUTE);
    await noPatientLeft(page);
    await settle(page);
    expect(sent).toEqual([]);
  });

  test('clears them when the page comes back into view after the limit, asking the server nothing', async ({ page }) => {
    await openList(page);
    await setVisible(page, false);
    const sent = apiRequests(page);
    await jump(page, clearsAfter('worker') + MINUTE);
    await setVisible(page, true);
    await noPatientLeft(page);
    await settle(page);
    expect(sent).toEqual([]);
  });

  test('clears them when the window takes focus after the limit, asking the server nothing', async ({ page }) => {
    await openList(page);
    const sent = apiRequests(page);
    await jump(page, clearsAfter('worker') + MINUTE);
    await page.evaluate(() => dispatchEvent(new Event('focus')));
    await noPatientLeft(page);
    await settle(page);
    expect(sent).toEqual([]);
  });

  test('once cleared, a restore from memory or a return into view asks the server nothing either', async ({ page }) => {
    await openList(page);
    const sent = apiRequests(page);
    await jump(page, clearsAfter('worker') + MINUTE);
    await page.evaluate(() => dispatchEvent(new Event('focus')));
    await noPatientLeft(page);
    // A real restore fires both events, in either order.
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await setVisible(page, true);
    await settle(page);
    await noPatientLeft(page);
    expect(sent).toEqual([]);
  });

  test('before the limit, coming back into view or taking focus leaves the list as it is and asks the server nothing', async ({ page }) => {
    await openList(page);
    const sent = apiRequests(page);
    await setVisible(page, false);
    await jump(page, clearsAfter('worker') - MINUTE);
    await setVisible(page, true);
    await page.evaluate(() => dispatchEvent(new Event('focus')));
    await settle(page);
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeVisible();
    for (const name of NAMES) await expect(page.getByText(name).first()).toBeVisible();
    expect(sent).toEqual([]);
  });
});

test.describe('My care and the account page, past the limit (T12; review TB-R18)', () => {
  test("My care clears a patient's record once 14 days have passed with no answer, asking the server nothing", async ({ page }) => {
    await openCare(page);
    const sent = apiRequests(page);
    await page.clock.fastForward(clearsAfter('patient') - MINUTE);
    await expect(page.getByText('Sample tablet').first()).toBeVisible();
    await page.clock.fastForward(2 * MINUTE);
    await expect(page.getByText(myCare.outLede.en)).toBeVisible();
    await expect(page.getByText('Sample tablet')).toHaveCount(0);
    await expect(page.getByText('Hello, Sample Patient')).toHaveCount(0);
    await settle(page);
    expect(sent).toEqual([]);
  });

  test("the account page clears an admin's signed-in panel when the browser restores it after the hour, asking the server nothing", async ({ page }) => {
    await stubApi(page.context(), ADMIN);
    await page.clock.install();
    await page.goto('/care/account');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.signedH.en);
    await expect(page.getByText('Sample Admin')).toBeVisible();
    const sent = apiRequests(page);
    await jump(page, clearsAfter('admin') + MINUTE);
    // Playwright's Chromium keeps no pages in memory, so the restore is the event the browser sends (care.spec.ts).
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.h1Login.en);
    await expect(page.getByText('Sample Admin')).toHaveCount(0);
    await settle(page);
    expect(sent).toEqual([]);
  });
});

test.describe('the account page, an answer on its way as it clears (T12; review TB-R18)', () => {
  test("a GET /me still on its way when the page clears doesn't bring the signed-in panel back", async ({ page }) => {
    const stub = await stubApi(page.context(), ADMIN);
    await page.clock.install();
    await page.goto('/care/account');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.signedH.en);
    // A restore before the limit asks again, and the answer is slow to come.
    stub.delay.set('/me', 1_500);
    const late = page.waitForResponse('**/api/v1/me');
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await jump(page, clearsAfter('admin') + MINUTE);
    await page.evaluate(() => dispatchEvent(new Event('focus')));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.h1Login.en);
    expect((await late).status()).toBe(200);
    await settle(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.h1Login.en);
    await expect(page.getByText('Sample Admin')).toHaveCount(0);
  });
});

test.describe("the account page after its own log-in: the absolute limit (T3, T12; review TB-R18)", () => {
  // The page asks GET /me first, signed out: the browser logs that 401 as a failed load.
  test.use({ expectedErrors: [/^Failed to load resource: the server responded with a status of 401/] });

  test("clears an admin's panel an hour after the log-in, though the API answered 50 minutes in", async ({ page }) => {
    const stub = await stubApi(page.context(), null);
    stub.loginAs = ADMIN;
    await page.clock.install();
    await page.goto('/care/account#login');
    await page.getByLabel(account.phone.en).fill('0900 000 0009');
    await page.getByLabel(account.pin.en).fill(PIN);
    await page.locator('form').getByRole('button', { name: account.login.en }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.signedH.en);
    // 50 minutes on, the browser restores the page and it asks again: the idle hour starts over.
    await page.clock.fastForward(50 * MINUTE);
    const asked = page.waitForResponse('**/api/v1/me');
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    expect((await asked).status()).toBe(200);
    const sent = apiRequests(page);
    await page.clock.fastForward(clearsAfter('admin') - 50 * MINUTE - MINUTE);
    await expect(page.getByText('Sample Admin')).toBeVisible();
    await page.clock.fastForward(2 * MINUTE);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.h1Login.en);
    await expect(page.getByText('Sample Admin')).toHaveCount(0);
    await settle(page);
    expect(sent).toEqual([]);
  });
});

test.describe('My QR code while the page is out of view (DB8; review TB-R18)', () => {
  /** My care with My QR code's sheet open on its first code. */
  async function openQr(page: Page) {
    const stub = await openCare(page);
    await page.getByRole('button', { name: myCare.showQr.en }).click();
    const sheet = page.getByRole('dialog', { name: myCare.qrTitle.en });
    await expect(sheet.locator('.c-codebig')).toHaveText(PATIENT_CODES[0]!);
    expect(stub.codes).toBe(1);
    return { stub, sheet };
  }

  test('asks for no new code while out of view, and for one as it comes back, once the old one is due', async ({ page }) => {
    const { stub, sheet } = await openQr(page);
    await setVisible(page, false);
    // Past the minute before the first code expires, when a page in view asks for the next.
    await page.clock.fastForward('30:00');
    await settle(page);
    expect(stub.codes).toBe(1);
    await setVisible(page, true);
    await expect(sheet.locator('.c-codebig')).toHaveText(PATIENT_CODES[1]!);
    expect(stub.codes).toBe(2);
  });

  test('back in view past the limit, the page clears first and asks for no code', async ({ page }) => {
    const { stub } = await openQr(page);
    await setVisible(page, false);
    const sent = apiRequests(page);
    await jump(page, clearsAfter('patient') + MINUTE);
    await setVisible(page, true);
    await expect(page.getByText(myCare.outLede.en)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await settle(page);
    expect(stub.codes).toBe(1);
    expect(sent).toEqual([]);
  });
});
