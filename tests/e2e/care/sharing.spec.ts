// My care's sharing card and code sheet in a browser (MY-CARE-PLAN 6.1, T5; MyCare.dc.html:221-233;
// phase D's D10, DQ2): a care build (npm run test:care) with its API answered by
// tests/e2e/care/api.ts's synthetic fixtures. Every page is also watched for CSP violations and
// console errors (tests/e2e/fixtures.ts).
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { account } from '../../../src/content/account.ts';
import { myCare } from '../../../src/content/mycare.ts';
import { fill } from '../../../src/content/types.ts';
import { fmtDate } from '../../../src/lib/care/format.ts';
import { expect, test } from '../fixtures.ts';
import { PATIENT, SHARE_CODE, SHARE_WORKER, stubApi } from './api.ts';

test.use({ expectedErrors: [/^Failed to load resource: the server responded with a status of (401|404|409|422|429|503)/] });

const t = (key: keyof typeof myCare) => myCare[key].en;

/** WCAG 2.2 AA rules, as axe tags them, once every fade has finished (care.spec.ts). */
async function axe(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(', ')}`);
}

const card = (page: Page) => page.locator('section', { has: page.getByRole('heading', { level: 2, name: t('shareH') }) });

test.describe('who can see my record (MyCare.dc.html:221-233; D10)', () => {
  test('lists each health worker with since and Stop sharing, after People I live with', async ({ page }) => {
    await stubApi(page.context(), PATIENT);
    await page.goto('/care');
    const share = card(page);
    await expect(share.getByText(t('shareNote'))).toBeVisible();
    await expect(share.locator('.c-share-name')).toHaveText(['Sample Nurse']);
    await expect(share).toContainText(fill(t('since'), { d: fmtDate('2026-11-10', 'en') }));
    await expect(share.getByRole('button', { name: t('stop') })).toHaveAccessibleDescription('Sample Nurse');
    // Its place: after People I live with, before the emergency line (MC:215-239).
    const order = await page.locator('h2.c-h2').allTextContents();
    expect(order.indexOf(t('shareH'))).toBe(order.indexOf(t('homeH')) + 1);
    expect(await axe(page)).toEqual([]);
  });

  test('Stop sharing ends it at once; a failure shows W50 and keeps it', async ({ page }) => {
    const stub = await stubApi(page.context(), PATIENT);
    await page.goto('/care');
    const share = card(page);
    stub.fail.set('DELETE /care/shares/synthetic-share-1', 503);
    await share.getByRole('button', { name: t('stop') }).click();
    await expect(share.getByRole('alert')).toHaveText(t('eMark'));
    await expect(share.locator('.c-share-name')).toHaveText(['Sample Nurse']);
    stub.fail.delete('DELETE /care/shares/synthetic-share-1');
    await share.getByRole('button', { name: t('stop') }).click();
    await expect(share.locator('.c-share')).toHaveCount(0);
    await expect(share.getByRole('alert')).toHaveCount(0);
    await expect(share.getByRole('button', { name: t('shareCode') })).toBeFocused();
    // The API wrapper sends an empty object with every write, as the Worker's field check expects.
    expect(stub.writes.at(-1)).toEqual({ method: 'DELETE', path: '/care/shares/synthetic-share-1', body: {} });
  });

  test('the code sheet: eCode when blank, W48 for a wrong code, W49 when locked', async ({ page }) => {
    const stub = await stubApi(page.context(), PATIENT);
    await page.goto('/care');
    await card(page).getByRole('button', { name: t('shareCode') }).click();
    const sheet = page.getByRole('dialog', { name: t('shareCode') });
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(t('eCode'));
    await sheet.getByLabel(t('codeLabel')).fill('TBPH-2222-3333');
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(account.eCodeInvalid.en);
    stub.reply.set('POST /care/shares/preview', { status: 429, body: { error: { code: 'too_many' } }, headers: { 'Retry-After': '1800' } });
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(fill(account.eLocked.en, { minutes: '30' }));
    await expect(sheet.getByLabel(t('codeLabel'))).toHaveValue('TBPH-2222-3333');
    expect(stub.writes.filter((w) => w.path === '/care/shares')).toEqual([]);
    expect(await axe(page)).toEqual([]);
  });

  test("shows who the code names and their facility before sharing (DQ2, T5), then Share adds them", async ({ page }) => {
    const stub = await stubApi(page.context(), PATIENT);
    await page.goto('/care');
    await card(page).getByRole('button', { name: t('shareCode') }).click();
    const sheet = page.getByRole('dialog', { name: t('shareCode') });
    await sheet.getByLabel(t('codeLabel')).fill(SHARE_CODE.toLowerCase());
    await sheet.getByRole('button', { name: t('save') }).click();
    // Step 2: nothing is shared yet; the question takes focus, then the name and the facility.
    await expect(sheet.getByText(t('shareAsk'))).toBeFocused();
    await expect(sheet.locator('.c-name')).toHaveText(SHARE_WORKER.display_name);
    await expect(sheet.getByText('Bangued Rural Health Unit')).toBeVisible();
    expect(stub.writes.filter((w) => w.path === '/care/shares')).toEqual([]);
    expect(await axe(page)).toEqual([]);

    await sheet.getByRole('button', { name: t('shareConfirm') }).click();
    await expect(sheet).toHaveCount(0);
    await expect(card(page).locator('.c-share-name')).toHaveText([SHARE_WORKER.display_name, 'Sample Nurse']);
    expect(stub.writes.filter((w) => w.path.startsWith('/care/shares'))).toEqual([
      { method: 'POST', path: '/care/shares/preview', body: { worker_code: SHARE_CODE.toLowerCase() } },
      { method: 'POST', path: '/care/shares', body: { worker_code: SHARE_CODE.toLowerCase() } },
    ]);
  });

  test('shows the card and the sheet in Filipino', async ({ page }) => {
    await stubApi(page.context(), PATIENT);
    await page.goto('/fil/care');
    await expect(page.getByRole('heading', { level: 2, name: myCare.shareH.fil })).toBeVisible();
    await page.getByRole('button', { name: myCare.shareCode.fil }).click();
    const sheet = page.getByRole('dialog', { name: myCare.shareCode.fil });
    await sheet.getByLabel(myCare.codeLabel.fil).fill(SHARE_CODE);
    await sheet.getByRole('button', { name: myCare.save.fil }).click();
    await expect(sheet.getByText(myCare.shareAsk.fil)).toBeVisible();
    await expect(sheet.getByRole('button', { name: myCare.shareConfirm.fil })).toBeVisible();
  });

  for (const size of [
    { width: 390, height: 640 },
    { width: 320, height: 568 },
  ]) {
    test(`at ${size.width}px the card fits and the code sheet keeps Share in view (P:1110)`, async ({ page }) => {
      await stubApi(page.context(), PATIENT);
      await page.setViewportSize(size);
      await page.goto('/care');
      await card(page).getByRole('button', { name: t('shareCode') }).click();
      const sheet = page.getByRole('dialog', { name: t('shareCode') });
      await sheet.getByLabel(t('codeLabel')).fill(SHARE_CODE);
      await sheet.getByRole('button', { name: t('save') }).click();
      await expect(sheet.getByRole('button', { name: t('shareConfirm') })).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      expect(await axe(page)).toEqual([]);
    });
  }
});
