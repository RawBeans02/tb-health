// QR codes and the scanner in a browser (MY-CARE-PLAN 6.3, T7; phase D's D11, DQ1, DB29): My
// care's QR sheet, and My patients' "Scan their code". The care project runs Chromium with a fake,
// allowed camera; its picture has no QR in it, so a stand-in BarcodeDetector reports what a test
// sets. WebKit has no fake camera, so there the two tests of the live camera skip. The QR's encoding
// and decoding are unit-tested (tests/unit/care-qr.test.ts), and real scanning is checked on phones
// (8.6). Made-up codes only.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { myCare } from '../../../src/content/mycare.ts';
import { myPatients } from '../../../src/content/patients.ts';
import { expect, test } from './fixtures.ts';
import { NEW_PATIENT, PATIENT, PATIENT_CODE, PATIENT_CODES, sampleList, stubApi, WORKER } from './api.ts';

test.use({ expectedErrors: [/^Failed to load resource: the server responded with a status of (401|404|409|422|429|503)/] });

const t = (key: keyof typeof myCare) => myCare[key].en;
const p = (key: keyof typeof myPatients) => myPatients[key].en;

/** WCAG 2.2 AA rules, as axe tags them, once every fade has finished (care.spec.ts). */
async function axe(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(', ')}`);
}

test.describe('My QR code (MyCare.dc.html:278-284; D11)', () => {
  test('shows the code as a QR and as text, with qrNote, W51 and Close, and no Save', async ({ page }) => {
    const stub = await stubApi(page.context(), PATIENT);
    await page.goto('/care');
    await page.getByRole('button', { name: t('showQr') }).click();
    const sheet = page.getByRole('dialog', { name: t('qrTitle') });
    await expect(sheet.getByRole('img', { name: t('qrAria') })).toBeVisible();
    expect(await sheet.locator('.c-qr path').getAttribute('d')).toMatch(/^M\d+ \d+h\d+v1h-\d+z/);
    await expect(sheet.locator('.c-codebig')).toHaveText(PATIENT_CODES[0]!);
    await expect(sheet.getByText(t('qrNote'))).toBeVisible();
    await expect(sheet.getByText(t('codeOnce'))).toBeVisible();
    await expect(sheet.getByRole('button', { name: t('save') })).toHaveCount(0);
    expect(stub.writes.filter((w) => w.path === '/care/patient-code')).toHaveLength(1);
    expect(await axe(page)).toEqual([]);
    await sheet.getByRole('button', { name: t('close') }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('button', { name: t('showQr') })).toBeFocused();
  });

  test('asks for a new code a minute before the old one expires, and stops when the sheet closes (DB8)', async ({ page }) => {
    const stub = await stubApi(page.context(), PATIENT);
    // The page's clock, driven by the test: a code lasts 10 minutes, and the next comes at 9.
    await page.clock.install();
    await page.goto('/care');
    await page.getByRole('button', { name: t('showQr') }).click();
    const sheet = page.getByRole('dialog', { name: t('qrTitle') });
    await expect(sheet.locator('.c-codebig')).toHaveText(PATIENT_CODES[0]!);
    await page.clock.fastForward('08:50');
    expect(stub.codes).toBe(1);
    await page.clock.fastForward('00:15');
    await expect(sheet.locator('.c-codebig')).toHaveText(PATIENT_CODES[1]!);
    expect(stub.codes).toBe(2);
    await sheet.getByRole('button', { name: t('close') }).click();
    await expect(sheet).toHaveCount(0);
    await page.clock.fastForward('30:00');
    expect(stub.codes).toBe(2);
  });

  test('a code that lands after the sheet closed asks for no more (DB8)', async ({ page }) => {
    const stub = await stubApi(page.context(), PATIENT);
    stub.delay.set('POST /care/patient-code', 1_500);
    await page.clock.install();
    await page.goto('/care');
    await page.getByRole('button', { name: t('showQr') }).click();
    const sheet = page.getByRole('dialog', { name: t('qrTitle') });
    await sheet.getByRole('button', { name: t('close') }).click();
    await expect(sheet).toHaveCount(0);
    // The answer lands with the sheet shut; nothing is shown, and no next code is asked for.
    await expect.poll(() => stub.codes, { timeout: 5_000 }).toBe(1);
    await page.waitForTimeout(500);
    await page.clock.fastForward('30:00');
    expect(stub.codes).toBe(1);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test("a code that won't come shows W52 (W2's line)", async ({ page }) => {
    const stub = await stubApi(page.context(), PATIENT);
    stub.fail.set('POST /care/patient-code', 503);
    await page.goto('/care');
    await page.getByRole('button', { name: t('showQr') }).click();
    const sheet = page.getByRole('dialog', { name: t('qrTitle') });
    await expect(sheet.getByRole('alert')).toHaveText(t('eMark'));
    await expect(sheet.locator('.c-qr')).toHaveCount(0);
  });
});

/** A camera that counts its starts and keeps its tracks, and a BarcodeDetector that reads window.__scan. */
async function camera(page: Page, refuse = false) {
  await page.addInitScript((refused: boolean) => {
    const w = window as unknown as { __camera: { calls: number; tracks: MediaStreamTrack[] }; __scan: string | null; BarcodeDetector: unknown };
    w.__camera = { calls: 0, tracks: [] };
    w.__scan = null;
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      w.__camera.calls += 1;
      if (refused) throw new DOMException('Permission denied', 'NotAllowedError');
      const stream = await real(constraints);
      w.__camera.tracks.push(...stream.getTracks());
      return stream;
    };
    w.BarcodeDetector = class {
      async detect() {
        return w.__scan ? [{ rawValue: w.__scan }] : [];
      }
    };
  }, refuse);
}

const starts = (page: Page) => page.evaluate(() => (window as unknown as { __camera: { calls: number } }).__camera.calls);
const tracks = (page: Page) => page.evaluate(() => (window as unknown as { __camera: { tracks: MediaStreamTrack[] } }).__camera.tracks.map((track) => track.readyState));
const scan = (page: Page, text: string) => page.evaluate((value) => ((window as unknown as { __scan: string }).__scan = value), text);

test.describe('Scan their code (Doctor.dc.html:186-190; D11, DB29, T7)', () => {
  test('the camera starts only on the tap; another code shows W53 and keeps it on; ours adds the patient and stops it', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', "WebKit has no fake camera: the live scanner is checked on Chromium here, and on an iPhone (8.6)");
    await camera(page);
    const stub = await stubApi(page.context(), WORKER);
    stub.patients = sampleList();
    await page.goto('/care/patients');
    await page.getByRole('button', { name: p('addPatient') }).click();
    const sheet = page.getByRole('dialog', { name: p('addPatient') });
    await expect(sheet.locator('.c-codebig')).toBeVisible();
    expect(await starts(page)).toBe(0);

    await sheet.getByRole('button', { name: p('tabScan') }).click();
    await expect(sheet.locator('.c-finder')).toHaveAttribute('data-live', '1');
    expect(await starts(page)).toBe(1);
    expect(await tracks(page)).toEqual(['live']);
    await expect(sheet.getByLabel(p('orType'))).toBeVisible();

    await scan(page, 'https://example.com/TBPH-K7QM-3XRA');
    await expect(sheet.getByRole('status')).toHaveText(p('eNotCode'));
    expect(await tracks(page)).toEqual(['live']);

    await scan(page, PATIENT_CODE);
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: NEW_PATIENT.display_name })).toBeVisible();
    expect(await tracks(page)).toEqual(['ended']);
    expect(stub.writes.filter((w) => w.path === '/worker/patients').map((w) => w.body)).toEqual([{ patient_code: PATIENT_CODE }]);
  });

  test('the camera stops when the sheet closes or the other tab is picked', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', "WebKit has no fake camera: the live scanner is checked on Chromium here, and on an iPhone (8.6)");
    await camera(page);
    const stub = await stubApi(page.context(), WORKER);
    stub.patients = sampleList();
    await page.goto('/care/patients');
    await page.getByRole('button', { name: p('addPatient') }).click();
    const sheet = page.getByRole('dialog', { name: p('addPatient') });
    await sheet.getByRole('button', { name: p('tabScan') }).click();
    await expect(sheet.locator('.c-finder')).toHaveAttribute('data-live', '1');
    await sheet.getByRole('button', { name: p('tabMine') }).click();
    await expect.poll(() => tracks(page)).toEqual(['ended']);
    await sheet.getByRole('button', { name: p('tabScan') }).click();
    await expect.poll(() => tracks(page)).toEqual(['ended', 'live']);
    await sheet.getByRole('button', { name: p('cancel') }).click();
    await expect(sheet).toHaveCount(0);
    await expect.poll(() => tracks(page)).toEqual(['ended', 'ended']);
    expect(await axe(page)).toEqual([]);
  });

  test('a refused camera shows W54, and the typed code still adds the patient', async ({ page }) => {
    await camera(page, true);
    const stub = await stubApi(page.context(), WORKER);
    stub.patients = sampleList();
    await page.goto('/care/patients');
    await page.getByRole('button', { name: p('addPatient') }).click();
    const sheet = page.getByRole('dialog', { name: p('addPatient') });
    await sheet.getByRole('button', { name: p('tabScan') }).click();
    await expect(sheet.getByRole('status')).toHaveText(p('eCamera'));
    await expect(sheet.locator('.c-finder')).toHaveAttribute('data-live', '0');
    await expect(sheet.locator('.c-finder')).toContainText(p('finder'));
    expect(await axe(page)).toEqual([]);
    await sheet.getByLabel(p('orType')).fill(PATIENT_CODE);
    await sheet.getByRole('button', { name: p('add') }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: NEW_PATIENT.display_name })).toBeVisible();
  });
});
