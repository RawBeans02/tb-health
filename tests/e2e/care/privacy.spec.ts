// Phase E's section on the account page (MC9): download my data and delete my account, against
// the stub API (api.ts). Made-up names and numbers only.
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { account } from '../../../src/content/account.ts';
import { myCare } from '../../../src/content/mycare.ts';
import { INACTIVE_MONTHS } from '../../../src/lib/care/limits.ts';
import { expect, test } from '../fixtures.ts';
import { ADMIN, PATIENT, PIN, stubApi, WORKER } from './api.ts';

// The browser notes each refused answer the stub gives: the wrong PIN's 401 and the failing download's 503.
test.use({ expectedErrors: [/^Failed to load resource: the server responded with a status of (401|503)/] });

const a = (key: keyof typeof account) => account[key].en;
const months = (line: string) => line.replace('{months}', String(INACTIVE_MONTHS));

/** WCAG 2.2 AA rules, as axe tags them (qa.spec.ts), once the page's animations have ended. */
async function axe(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(', ')}`);
}

test.describe("the account page's data section (phase E, MC9)", () => {
  test('a patient sees the section and the inactive-account line, and downloads the export as a JSON file', async ({ page }) => {
    await stubApi(page.context(), PATIENT);
    await page.goto('/care/account');
    await expect(page.getByRole('heading', { level: 2, name: a('dataH') })).toBeVisible();
    await expect(page.getByText(months(a('dataInactive')))).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: a('dataDownload') }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^tb-ph-my-care-\d{4}-\d{2}-\d{2}\.json$/);
    expect(JSON.parse(readFileSync(await file.path(), 'utf8'))).toMatchObject({ format: 'tb-ph-my-care', account: { role: 'patient' } });
    expect(await axe(page)).toEqual([]);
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

  test('an admin can download, and has no delete button', async ({ page }) => {
    await stubApi(page.context(), ADMIN);
    await page.goto('/care/account');
    await expect(page.getByRole('button', { name: a('dataDownload') })).toBeVisible();
    await expect(page.getByRole('button', { name: a('dataDelete') })).toHaveCount(0);
  });

  test('a download that fails says so where its button is', async ({ page }) => {
    const stub = await stubApi(page.context(), PATIENT);
    stub.fail.set('/me/export', 503);
    await page.goto('/care/account');
    await page.getByRole('button', { name: a('dataDownload') }).click();
    await expect(page.getByRole('alert')).toHaveText(a('eUnavailable'));
  });

  test('the Filipino page has the Filipino lines', async ({ page }) => {
    await stubApi(page.context(), PATIENT);
    await page.goto('/fil/care/account');
    await expect(page.getByRole('heading', { level: 2, name: account.dataH.fil })).toBeVisible();
    await expect(page.getByText(months(account.dataInactive.fil))).toBeVisible();
    await expect(page.getByRole('button', { name: account.dataDelete.fil })).toBeVisible();
  });
});
