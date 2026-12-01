// "Log out everywhere" on the account page (decision MC17; review TB-R13): W74 opens a sheet with
// W75, W76 and the PIN field, which posts the PIN to /auth/logout-all. On success every session of
// the account ends, this one too, and the page shows its own signed-out state, as Log out does.
// Two browser contexts share one stub server (api.ts newServer), so the other browser's session
// ends as the real Worker's does (tests/api/auth.test.ts "logs out everywhere only with the PIN,
// and then every session is gone"). Made-up names and numbers only.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { account } from '../../../src/content/account.ts';
import { myCare } from '../../../src/content/mycare.ts';
import { expect, test } from './fixtures.ts';
import { ADMIN, newServer, PATIENT, PIN, stubApi, WORKER } from './api.ts';

// The browser notes each refused answer the stub gives: the wrong PIN's and the ended session's
// 401, the lock's 429 and the unavailable 503.
test.use({ expectedErrors: [/^Failed to load resource: the server responded with a status of (401|429|503)/] });

const a = (key: keyof typeof account) => account[key].en;

/** WCAG 2.2 AA rules, as axe tags them (qa.spec.ts), once the page's animations have ended. */
async function axe(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(', ')}`);
}

/** The sheet, opened from W74 on the signed-in account page. */
async function openSheet(page: Page) {
  await page.getByRole('button', { name: a('logoutAll'), exact: true }).click();
  const sheet = page.getByRole('dialog', { name: a('logoutAllH') });
  await expect(sheet).toBeVisible();
  return sheet;
}

test.describe('Log out everywhere (MC17; review TB-R13)', () => {
  test("ends every session with the PIN: this page shows its signed-out state, and another browser's session gets 401", async ({ page, browser, baseURL }) => {
    const server = newServer();
    const stub = await stubApi(page.context(), PATIENT, server);
    // A second browser, signed in as the same patient. Like the first (fixtures.ts), it can't reach another origin.
    const other = await browser.newContext({ baseURL });
    const escaped = new URL(baseURL!).origin.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    await other.route(new RegExp(`^(?!${escaped}(?:[/?#]|$))(?:https?|wss?)://`), (route) => route.abort('blockedbyclient'));
    try {
      await stubApi(other, PATIENT, server);
      const otherPage = await other.newPage();
      await otherPage.goto('/care/account');
      await expect(otherPage.getByRole('heading', { level: 1 })).toHaveText(a('signedH'));
      expect(await otherPage.evaluate(() => fetch('/api/v1/me').then((answer) => answer.status))).toBe(200);

      await page.goto('/care/account');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(a('signedH'));
      const sheet = await openSheet(page);
      await expect(sheet.getByText(a('logoutAllAsk'))).toBeVisible();
      await expect(sheet.getByRole('button', { name: myCare.cancel.en })).toBeVisible();
      expect(await axe(page)).toEqual([]);
      await sheet.getByLabel(a('pin')).fill(PIN);
      await sheet.getByRole('button', { name: a('logoutAll'), exact: true }).click();
      // This page: the log-in form, as after Log out, with focus on its heading.
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(a('h1Login'));
      await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(stub.writes.filter((write) => write.path === '/auth/logout-all')).toEqual([{ method: 'POST', path: '/auth/logout-all', body: { pin: PIN } }]);
      expect(await page.evaluate(() => fetch('/api/v1/me').then((answer) => answer.status))).toBe(401);
      // The other browser's session has ended too: the API answers it 401, and reloaded, its page
      // opens signed out, on sign-up as any signed-out load does.
      expect(await otherPage.evaluate(() => fetch('/api/v1/me').then((answer) => answer.status))).toBe(401);
      await otherPage.reload();
      await expect(otherPage.getByRole('heading', { level: 1 })).toHaveText(a('h1_1'));
      await expect(otherPage.getByRole('button', { name: a('logoutAll'), exact: true })).toHaveCount(0);
    } finally {
      await other.close();
    }
  });

  test('a wrong PIN keeps the sheet open with W70; a lock, a code needed and unavailable show MC1 lines; Cancel keeps the session', async ({ page }) => {
    const stub = await stubApi(page.context(), PATIENT);
    await page.goto('/care/account');
    const sheet = await openSheet(page);
    const confirm = () => sheet.getByRole('button', { name: a('logoutAll'), exact: true }).click();
    await confirm();
    await expect(sheet.getByRole('alert')).toHaveText(a('ePin'));
    await sheet.getByLabel(a('pin')).fill('000000');
    await confirm();
    await expect(sheet.getByRole('alert')).toHaveText(a('ePinWrong'));
    stub.reply.set('/auth/logout-all', { status: 429, body: { error: { code: 'locked' } }, headers: { 'Retry-After': '900' } });
    await confirm();
    await expect(sheet.getByRole('alert')).toHaveText(a('eLocked').replace('{minutes}', '15'));
    stub.reply.set('/auth/logout-all', { status: 401, body: { error: { code: 'code_needed' } } });
    await confirm();
    await expect(sheet.getByRole('alert')).toHaveText(a('eCodeNeeded'));
    stub.reply.delete('/auth/logout-all');
    stub.fail.set('/auth/logout-all', 503);
    await confirm();
    await expect(sheet.getByRole('alert')).toHaveText(a('eUnavailable'));
    await sheet.getByRole('button', { name: myCare.cancel.en }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(a('signedH'));
    expect(stub.me).not.toBeNull();
  });

  test('every signed-in role has it, and the Filipino page has the Filipino lines', async ({ page }) => {
    // Each stub answers in place of the one before it: Playwright runs the newest matching route first.
    for (const who of [WORKER, ADMIN]) {
      await stubApi(page.context(), who);
      await page.goto('/care/account');
      await expect(page.getByRole('button', { name: a('logoutAll'), exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: a('logout'), exact: true })).toBeVisible();
    }
    await stubApi(page.context(), PATIENT);
    await page.goto('/fil/care/account');
    await page.getByRole('button', { name: account.logoutAll.fil, exact: true }).click();
    const sheet = page.getByRole('dialog', { name: account.logoutAllH.fil });
    await expect(sheet.getByText(account.logoutAllAsk.fil)).toBeVisible();
    await expect(sheet.getByRole('button', { name: account.logoutAll.fil, exact: true })).toBeVisible();
  });
});
