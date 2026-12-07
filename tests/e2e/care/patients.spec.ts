// My patients in a browser (MY-CARE-PLAN 6.1, 8.4; design/v8/Doctor.dc.html; phase D): a care
// build (npm run test:care) with its API answered by tests/e2e/care/api.ts's synthetic fixtures.
// Every page is also watched for CSP violations and console errors (tests/e2e/fixtures.ts).
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { account } from '../../../src/content/account.ts';
import { careChecked, careFeel, careKind, careMeta, careStage, careWhy, myCare } from '../../../src/content/mycare.ts';
import { careHow, careStatus, myPatients } from '../../../src/content/patients.ts';
import { fill, pick } from '../../../src/content/types.ts';
import { fmtDate } from '../../../src/lib/care/format.ts';
import { groups, rowMeta, whyLine, type ListPatient, type PatientRecord } from '../../../src/lib/care/patients.ts';
import { expect, test } from './fixtures.ts';
import { ADMIN, NEW_PATIENT, PATIENT, PATIENT_CODE, PIN, sampleList, samplePatient, stubApi, WORKER, WORKER_CODE, type Stub } from './api.ts';

// A refused API call (401 signed out, 403 for anyone who isn't a health worker) is logged by the
// browser as a failed load.
test.use({ expectedErrors: [/^Failed to load resource: the server responded with a status of (401|403|404|409|422|429|503)/] });

const t = (key: keyof typeof myPatients) => myPatients[key].en;

/** WCAG 2.2 AA rules, as axe tags them, once every fade has finished (care.spec.ts). */
async function axe(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(', ')}`);
}

test.describe("My patients' states (Doctor.dc.html:42-63; DB24)", () => {
  for (const [who, me] of [
    ['someone signed out', null],
    ['a patient', PATIENT],
    ['an admin', ADMIN],
  ] as const) {
    test(`shows the gate to ${who}, with Log in`, async ({ page }) => {
      await stubApi(page.context(), me);
      await page.goto('/care/patients');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('h1'));
      await expect(page.getByText(t('gate'))).toBeVisible();
      await expect(page.getByRole('link', { name: t('login') })).toHaveAttribute('href', '/care/account#login');
      await expect(page.locator('.tb-banner')).toBeVisible();
      await expect(page).toHaveTitle(careMeta.patientsTitle.en);
      expect(await axe(page)).toEqual([]);
    });
  }

  for (const [who, me] of [
    ['not verified yet', { ...WORKER, verified: false }],
    ['suspended', { ...WORKER, suspended: true }],
  ] as const) {
    test(`tells a health worker ${who} they can't see patients (W36, MC8), with the emergency line and Log out`, async ({ page }) => {
      await stubApi(page.context(), me);
      await page.goto('/care/patients');
      await expect(page.getByText(t('notAllowed'))).toBeVisible();
      await expect(page.locator('.tb-banner')).toBeVisible();
      await expect(page.getByText(myCare.safety.en)).toBeVisible();
      await expect(page.getByRole('button', { name: t('logout') })).toBeVisible();
      expect(await axe(page)).toEqual([]);
    });
  }

  for (const lang of ['en', 'fil'] as const) {
    test(`shows the failed state, and Try again loads the page: a server failure gives W30's line, not the connection's (${lang})`, async ({ page }) => {
      const stub = await stubApi(page.context(), WORKER);
      stub.fail.set('/worker/patients', 503);
      await page.goto(lang === 'en' ? '/care/patients' : '/fil/care/patients');
      await expect(page.getByRole('alert')).toContainText(account.eUnavailable[lang]);
      await expect(page.getByRole('alert')).not.toContainText(myPatients.errText[lang]);
      stub.fail.delete('/worker/patients');
      await page.getByRole('button', { name: myPatients.retry[lang] }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(myPatients.h1[lang]);
      await expect(page.getByRole('button', { name: myPatients.logout[lang] })).toBeVisible();
    });
  }

  test.describe('with no answer at all', () => {
    // An aborted request is logged by the browser as a failed load.
    test.use({ expectedErrors: [/^Failed to load resource/] });

    for (const lang of ['en', 'fil'] as const) {
      test(`keeps "check your connection" (${lang})`, async ({ page }) => {
        await stubApi(page.context(), WORKER);
        await page.route('**/api/v1/worker/patients', (route) => route.abort('internetdisconnected'));
        await page.goto(lang === 'en' ? '/care/patients' : '/fil/care/patients');
        await expect(page.getByRole('alert')).toContainText(myPatients.errText[lang]);
        await expect(page.getByRole('alert')).not.toContainText(account.eUnavailable[lang]);
      });
    }
  });

  test('a verified health worker logs out to the gate, with focus on its heading', async ({ page }) => {
    await stubApi(page.context(), WORKER);
    await page.goto('/care/patients');
    await expect(page.getByText(myCare.safety.en)).toBeVisible();
    await page.getByRole('button', { name: t('logout') }).click();
    await expect(page.getByText(t('gate'))).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  });

  test('shows in Filipino on /fil/care/patients', async ({ page }) => {
    await stubApi(page.context(), null);
    await page.goto('/fil/care/patients');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(myPatients.h1.fil);
    await expect(page).toHaveTitle(careMeta.patientsTitle.fil);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', careMeta.patientsDescription.fil);
  });
});

test.describe('the ways in (DB17, DB23)', () => {
  test("a verified health worker's log-in goes to My patients @phone", async ({ page }) => {
    const stub = await stubApi(page.context(), null);
    stub.loginAs = WORKER;
    await page.goto('/care/account#login');
    await page.getByLabel(account.phone.en).fill('0900 000 0004');
    await page.getByLabel(account.pin.en).fill(PIN);
    await page.locator('form').getByRole('button', { name: account.login.en }).click();
    await expect(page).toHaveURL(/\/care\/patients$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('h1'));
  });

  test('My care sends a verified health worker on, and gives a suspended one W4', async ({ page }) => {
    const stub = await stubApi(page.context(), WORKER);
    await page.goto('/care');
    await page.getByRole('link', { name: myCare.goDoctor.en }).click();
    await expect(page).toHaveURL(/\/care\/patients$/);
    stub.me = { ...WORKER, suspended: true };
    await page.goto('/care');
    await expect(page.getByText(myCare.wrongRole.en)).toBeVisible();
    await expect(page.getByRole('link', { name: myCare.goDoctor.en })).toHaveCount(0);
  });
});

const words = pick(myPatients, 'en');
const labels = { stages: pick(careStage, 'en'), kinds: pick(careKind, 'en'), feel: pick(careFeel, 'en'), why: pick(careWhy, 'en'), checked: pick(careChecked, 'en'), how: pick(careHow, 'en') };
const listed = () => sampleList().patients as ListPatient[];
const record = (id: string) => samplePatient(id) as unknown as PatientRecord;
const row = (page: Page, name: string) => page.locator('.c-prow', { hasText: name });
/** Nothing wider than the window: no sideways scroll at 320px (CP's phone checks). */
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.describe("My patients' list and record (Doctor.dc.html:66-139; D8)", () => {
  test('lists no one yet with none, the key, the emergency line and Log out', async ({ page }) => {
    await stubApi(page.context(), WORKER);
    await page.goto('/care/patients');
    await expect(page.getByText(t('none'))).toBeVisible();
    await expect(page.getByText(t('key'))).toBeVisible();
    await expect(page.getByText(myCare.safety.en)).toBeVisible();
    await expect(page.locator('.tb-banner')).toBeVisible();
    await expect(page.locator('.c-detail')).not.toContainText(t('choose'));
    expect(await axe(page)).toEqual([]);
  });

  test("shows the chips' counts, each row's status, meta and why line, and filters by chip (DB16, DB19)", async ({ page }) => {
    const stub = await stubApi(page.context(), WORKER);
    stub.patients = sampleList();
    await page.goto('/care/patients');
    const chips = page.getByRole('group', { name: t('filterAria') }).getByRole('button');
    await expect(chips).toHaveText([`${t('fAll')} 3`, `${careStatus.check.en} 1`, `${t('fFeel')} 2`, `${careStatus.ok.en} 1`]);
    await expect(chips.first()).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.c-prow .c-pname')).toHaveText(['Sample Ana', 'Sample Ben', 'Sample Cora']);
    for (const patient of listed()) {
      const meta = rowMeta(patient, words, labels);
      await expect(row(page, patient.display_name).locator('.c-status')).toHaveText(careStatus[patient.status].en);
      await expect(row(page, patient.display_name).locator('.c-pmeta')).toContainText(meta.week);
      if (meta.stage) await expect(row(page, patient.display_name).locator('.c-pmeta')).toContainText(meta.stage);
      await expect(row(page, patient.display_name).locator('.c-dot')).toHaveCount(7);
    }
    // Only an open patient has a why line: Ana's two missed days and her flagged complaint.
    const why = whyLine(true, listed()[0]!.reasons, words, labels);
    expect(why).toBe(`${fill(t('whyMissed'), { n: '2' })}. ${fill(t('whyFeel'), { x: careFeel.yellow.en })}`);
    await expect(row(page, 'Sample Ana').locator('.c-pwhy')).toHaveText(why);
    await expect(page.locator('.c-prow .c-pwhy')).toHaveCount(1);

    await chips.nth(2).click();
    await expect(chips.nth(2)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.c-prow .c-pname')).toHaveText(['Sample Ana', 'Sample Cora']);
    await chips.nth(3).click();
    await expect(page.locator('.c-prow .c-pname')).toHaveText(['Sample Ben']);
    await chips.nth(1).click();
    await expect(page.locator('.c-prow .c-pname')).toHaveText(['Sample Ana']);
    expect(await axe(page)).toEqual([]);
  });

  test('opens the first patient beside the list from 64em, and the record shows its cards and groups', async ({ page }) => {
    const stub = await stubApi(page.context(), WORKER);
    stub.patients = sampleList();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/care/patients');
    const ana = record('synthetic-patient-a');
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(row(page, 'Sample Ana')).toHaveAttribute('aria-current', 'true');
    const detail = page.locator('.c-detail');
    await expect(detail).toContainText(fill(t('updated'), { d: fmtDate('2026-11-23', 'en') }));
    await expect(detail.locator('.c-pwhy')).toHaveText(whyLine(ana.open, ana.reasons, words, labels));
    // The stage card: step 4 of 5 in treatment, its label and the bar (DR:106-114).
    await expect(detail.locator('.c-strip')).toHaveAttribute('aria-label', `${fill(t('stepOf'), { n: '4' })}: ${careStage.continuation.en}`);
    await expect(detail.locator('.c-stage-name')).toHaveText(careStage.continuation.en);
    await expect(detail.locator('.c-bar')).toHaveCount(1);
    expect(await detail.locator('.c-bar > span').evaluate((el) => (el as HTMLElement).style.width)).toBe(`${ana.progress!.pct}%`);
    // The 14 days: dots as one image named by the summary, and today's line (DR:117-121).
    const adh = fill(t('adh14'), { n: String(ana.summary.full), m: String(ana.summary.counted), x: String(ana.summary.missed) });
    await expect(detail.getByRole('img', { name: adh })).toBeVisible();
    await expect(detail.locator('.c-dots .c-dot')).toHaveCount(14);
    await expect(detail.getByText(t('todayOpen'))).toBeVisible();
    // The groups, in DR:349's order, each empty or with its entries (the cards sit in .c-grid2).
    const all = groups(ana, words, labels, 'en');
    await expect(detail.locator(':scope > section > h3')).toHaveText(all.map((g) => g.title));
    for (const group of all) {
      const section = detail.locator(':scope > section', { has: page.getByRole('heading', { level: 3, name: group.title, exact: true }) });
      if (group.items.length) await expect(section.locator('li .c-name')).toHaveText(group.items.map((i) => i.title));
      else await expect(section.getByText(t('empty'))).toBeVisible();
    }
    expect(await axe(page)).toEqual([]);

    await row(page, 'Sample Ben').click();
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Ben' })).toBeVisible();
    await expect(row(page, 'Sample Ben')).toHaveAttribute('aria-current', 'true');
    await expect(row(page, 'Sample Ana')).toHaveAttribute('aria-current', 'false');
    await expect(detail).toContainText(fill(t('lastFollow'), { d: fmtDate('2026-11-21', 'en'), how: careHow.call.en, note: 'Sample record fixture agreed' }));
    await expect(detail.locator('.c-pwhy')).toHaveCount(0);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  for (const size of [
    { width: 390, height: 640 },
    { width: 320, height: 568 },
  ]) {
    test(`shows one pane at ${size.width}px: a pick opens the record with focus on the name, Back returns to the list's heading (DB26) @phone`, async ({ page }) => {
      const stub = await stubApi(page.context(), WORKER);
      stub.patients = sampleList();
      await page.setViewportSize(size);
      await page.goto('/care/patients');
      await expect(row(page, 'Sample Ana')).toBeVisible();
      await expect(page.locator('.c-detail')).toBeHidden();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      expect(await axe(page)).toEqual([]);

      await row(page, 'Sample Cora').click();
      const name = page.getByRole('heading', { level: 2, name: 'Sample Cora' });
      await expect(name).toBeFocused();
      await expect(page.locator('.c-pane')).toBeHidden();
      await expect(page).toHaveURL(/\/care\/patients$/);
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      expect(await axe(page)).toEqual([]);

      await page.getByRole('button', { name: t('h1') }).click();
      await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
      await expect(row(page, 'Sample Cora')).toBeVisible();
    });
  }

  // A patient's first day: today's doses are due and not marked yet, so the week counts no day.
  const firstDay = () => {
    const list = sampleList();
    const eli = { ...NEW_PATIENT, id: 'synthetic-patient-e', display_name: 'Sample Eli', stage: 'intensive', month: { month: 1, months: 6 }, days: ['none', 'none', 'none', 'none', 'none', 'none', 'today'], status: 'ok' };
    return { ...list, counts: { ...list.counts, all: 4, ok: 2 }, patients: [eli, ...list.patients] };
  };
  for (const size of [
    { width: 390, height: 640 },
    { width: 320, height: 568 },
  ]) {
    for (const lang of ['en', 'fil'] as const) {
      test(`a first day's row says today's doses aren't marked yet, not No doses due, with no sideways scroll at ${size.width}px (${lang}) @phone`, async ({ page }) => {
        const stub = await stubApi(page.context(), WORKER);
        stub.patients = firstDay();
        await page.setViewportSize(size);
        await page.goto(lang === 'en' ? '/care/patients' : '/fil/care/patients');
        await expect(row(page, 'Sample Eli').locator('.c-pmeta')).toContainText(myPatients.todayOpen[lang]);
        await expect(row(page, 'Sample Eli').locator('.c-pmeta')).not.toContainText(myPatients.noDoses[lang]);
        await expect(row(page, 'Sample Cora').locator('.c-pmeta')).toContainText(myPatients.noDoses[lang]);
        expect(await overflow(page)).toBeLessThanOrEqual(0);
        expect(await axe(page)).toEqual([]);
      });
    }
  }

  test("a record that fails shows W30's line and Try again; a stopped share returns to the list without them (W40, DB22)", async ({ page }) => {
    const stub = await stubApi(page.context(), WORKER);
    stub.patients = sampleList();
    stub.fail.set('/worker/patients/synthetic-patient-a', 503);
    await page.goto('/care/patients');
    const detail = page.locator('.c-detail');
    await expect(detail.getByRole('alert')).toContainText(account.eUnavailable.en);
    stub.fail.delete('/worker/patients/synthetic-patient-a');
    await detail.getByRole('button', { name: t('retry') }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeVisible();

    // Ben stops sharing: his record is 404, and the list comes back without him.
    stub.patients = { ...sampleList(), counts: { all: 2, check: 1, feel: 2, ok: 0 }, patients: sampleList().patients.filter((p) => p.id !== 'synthetic-patient-b') };
    await row(page, 'Sample Ben').click();
    await expect(row(page, 'Sample Ben')).toHaveCount(0);
    await expect(page.locator('.c-prow .c-pname')).toHaveText(['Sample Ana', 'Sample Cora']);
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(page.getByRole('group', { name: t('filterAria') }).getByRole('button').first()).toHaveText(`${t('fAll')} 2`);
  });

  test('asks again after a restore from memory, and opens the same record again (P:846; T12)', async ({ page }) => {
    const stub = await stubApi(page.context(), WORKER);
    stub.patients = sampleList();
    await page.goto('/care/patients');
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeVisible();
    // The record as the server has it now, so its heading shows it was asked for again.
    stub.reply.set('/worker/patients/synthetic-patient-a', { status: 200, body: { ...samplePatient('synthetic-patient-a'), display_name: 'Sample Ana Again' } });
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana Again' })).toBeVisible();
    await expect(page.locator('.c-loading')).toHaveCount(0);
  });

  test('shows the list and the record in Filipino', async ({ page }) => {
    const stub = await stubApi(page.context(), WORKER);
    stub.patients = sampleList();
    await page.goto('/fil/care/patients');
    const chips = page.getByRole('group', { name: myPatients.filterAria.fil }).getByRole('button');
    await expect(chips).toHaveText([`${myPatients.fAll.fil} 3`, `${careStatus.check.fil} 1`, `${myPatients.fFeel.fil} 2`, `${careStatus.ok.fil} 1`]);
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeVisible();
    await expect(page.locator('.c-detail')).toContainText(myPatients.adhH.fil);
    await expect(page.locator('.c-detail')).toContainText(myPatients.gFeel.fil);
    expect(await axe(page)).toEqual([]);
  });

  for (const lang of ['en', 'fil'] as const) {
    test(`says who added each medicine and consultation, after its line's date or times (MC37) (${lang})`, async ({ page }) => {
      const stub = await stubApi(page.context(), WORKER);
      stub.patients = sampleList();
      stub.notes = [{ id: 'synthetic-note-1', seen_on: '2026-11-22', place: null, seen_by: 'Sample Worker', notes: 'Sample worker note.', next_visit_on: null, mine: true }];
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(lang === 'en' ? '/care/patients' : '/fil/care/patients');
      await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeVisible();
      const entry = (text: string) => page.locator('.c-detail .c-list > li').filter({ hasText: text });
      await expect(entry('Sample tablet').locator('.c-entry-meta')).toHaveText(`6:00 AM, ${myPatients.byPatient[lang]}`);
      await expect(entry('Sample notes.').locator('.c-entry-meta')).toHaveText(`${fmtDate('2026-11-03', lang)}, Sample health center, ${myPatients.byPatient[lang]}`);
      await expect(entry('Sample worker note.').locator('.c-entry-meta')).toHaveText(`${fmtDate('2026-11-22', lang)}, ${myPatients.byHw[lang]}`);
      // The note's Remove is still described by its date and its title alone.
      await expect(entry('Sample worker note.').getByRole('button', { name: myCare.remove[lang], exact: true })).toHaveAccessibleDescription(`${fmtDate('2026-11-22', lang)} Sample Worker`);
      // Only medicines and consultations: a weight, say, says nothing of who added it.
      await expect(page.locator('.c-detail').getByText(myPatients.byPatient[lang])).toHaveCount(2);
      await expect(page.locator('.c-detail').getByText(myPatients.byHw[lang])).toHaveCount(1);
      expect(await axe(page)).toEqual([]);
    });
  }
});

/** A worker on My patients with the three made-up patients, Ana's record open beside the list. */
async function withAna(page: Page, size = { width: 1280, height: 800 }): Promise<Stub> {
  const stub = await stubApi(page.context(), WORKER);
  stub.patients = sampleList();
  await page.setViewportSize(size);
  await page.goto('/care/patients');
  if (size.width < 1024) await row(page, 'Sample Ana').click();
  await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeVisible();
  return stub;
}

const ANA = '/worker/patients/synthetic-patient-a';
const refusal = (fields: Record<string, string>) => ({ status: 422, body: { error: { code: 'validation', fields } } });

test.describe("My patients' sheets (Doctor.dc.html:147-197; D9)", () => {
  test('Add a patient shows my code with codeNote and Close, and no Save (DB33)', async ({ page }) => {
    await withAna(page);
    await page.getByRole('button', { name: t('addPatient') }).click();
    const sheet = page.getByRole('dialog', { name: t('addPatient') });
    await expect(sheet.getByRole('button', { name: t('tabMine') })).toHaveAttribute('aria-pressed', 'true');
    await expect(sheet.locator('.c-codebig')).toHaveText(WORKER_CODE);
    await expect(sheet.getByText(t('codeNote'))).toBeVisible();
    await expect(sheet.getByRole('button', { name: t('save') })).toHaveCount(0);
    await expect(sheet.locator('svg')).toHaveCount(0);
    expect(await axe(page)).toEqual([]);
    await sheet.getByRole('button', { name: t('close') }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('button', { name: t('addPatient') })).toBeFocused();
  });

  test("adds a patient by their typed code and opens their record (DB5); a wrong code is W44, too many tries W45", async ({ page }) => {
    const stub = await withAna(page);
    await page.getByRole('button', { name: t('addPatient') }).click();
    const sheet = page.getByRole('dialog', { name: t('addPatient') });
    await sheet.getByRole('button', { name: t('tabScan') }).click();
    const field = sheet.getByLabel(t('orType'));
    await sheet.getByRole('button', { name: t('add') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(t('eScan'));

    await field.fill('TBPH-2222-3333');
    await sheet.getByRole('button', { name: t('add') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(account.eCodeInvalid.en);
    await expect(field).toHaveValue('TBPH-2222-3333');

    stub.reply.set('POST /worker/patients', { status: 429, body: { error: { code: 'too_many' } }, headers: { 'Retry-After': '900' } });
    await sheet.getByRole('button', { name: t('add') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(fill(account.eLocked.en, { minutes: '15' }));
    stub.reply.set('POST /worker/patients', { status: 429, body: { error: { code: 'too_many' } }, headers: { 'Retry-After': '40' } });
    await sheet.getByRole('button', { name: t('add') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(fill(account.eLocked1.en, { minutes: '1' }));
    stub.reply.delete('POST /worker/patients');

    // Typed as people type it: lower case, spaces for dashes.
    await field.fill(PATIENT_CODE.toLowerCase().replace(/-/g, ' '));
    await sheet.getByRole('button', { name: t('add') }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: NEW_PATIENT.display_name })).toBeVisible();
    await expect(row(page, NEW_PATIENT.display_name)).toHaveAttribute('aria-current', 'true');
    expect(stub.writes.filter((w) => w.path === '/worker/patients').at(-1)?.body).toEqual({ patient_code: PATIENT_CODE.toLowerCase().replace(/-/g, ' ') });
  });

  test('Add a note: eNote when blank, W42 with its limit, the save with its next visit', async ({ page }) => {
    const stub = await withAna(page);
    await page.getByRole('button', { name: t('noteH') }).click();
    const sheet = page.getByRole('dialog', { name: t('noteH') });
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(t('eNote'));
    await sheet.getByLabel(t('fNotes')).fill('Sample note fixture');
    await sheet.getByLabel(t('fNext')).fill('2026-12-01');
    stub.reply.set(`POST ${ANA}/notes`, refusal({ notes: 'too_long' }));
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(fill(myCare.eTooLong.en, { max: '2000' }));
    // A next visit before today: no line names it yet, so W41's, with what was typed kept.
    stub.reply.set(`POST ${ANA}/notes`, refusal({ next_visit_on: 'before_today' }));
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(myCare.eSave.en);
    await expect(sheet.getByLabel(t('fNotes'))).toHaveValue('Sample note fixture');
    stub.reply.delete(`POST ${ANA}/notes`);
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet).toHaveCount(0);
    expect(stub.writes.at(-1)).toEqual({ method: 'POST', path: `${ANA}/notes`, body: { notes: 'Sample note fixture', next_visit_on: '2026-12-01' } });
  });

  test('Update stage and Log a check-in save; a failed save is W41 and keeps what was typed (P:801)', async ({ page }) => {
    const stub = await withAna(page);
    await page.getByRole('button', { name: t('changeStage') }).click();
    let sheet = page.getByRole('dialog', { name: t('changeStage') });
    await expect(sheet.getByRole('radio', { name: careStage.continuation.en })).toHaveAttribute('aria-checked', 'true');
    await sheet.getByRole('radio', { name: careStage.done.en }).click();
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet).toHaveCount(0);
    expect(stub.writes.at(-1)).toEqual({ method: 'POST', path: `${ANA}/stage`, body: { stage: 'done' } });

    await page.getByRole('button', { name: t('followBtn') }).click();
    sheet = page.getByRole('dialog', { name: t('followBtn') });
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(t('eFollow'));
    await sheet.getByLabel(t('fHow')).selectOption('text');
    await sheet.getByLabel(t('fFollowNote')).fill('Sample agreement fixture');
    stub.fail.set(`POST ${ANA}/check-ins`, 503);
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(myCare.eSave.en);
    await expect(sheet.getByLabel(t('fFollowNote'))).toHaveValue('Sample agreement fixture');
    stub.fail.delete(`POST ${ANA}/check-ins`);
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet).toHaveCount(0);
    expect(stub.writes.at(-1)).toEqual({ method: 'POST', path: `${ANA}/check-ins`, body: { how: 'text', agreed: 'Sample agreement fixture' } });
  });

  test("Answer: the question shown, W43 if someone answered first, and focus on the name once the answered record lands", async ({ page }) => {
    const stub = await withAna(page);
    const question = record('synthetic-patient-a').questions[0]!;
    const answer = page.getByRole('button', { name: t('ansBtn') });
    await expect(answer).toHaveAccessibleDescription(question.text);
    await answer.click();
    const sheet = page.getByRole('dialog', { name: t('ansH') });
    await expect(sheet.locator('.c-ansq')).toHaveText(question.text);
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(t('eAns'));
    await sheet.getByLabel(t('fAns')).fill('Sample answer fixture');
    stub.reply.set(`POST ${ANA}/questions/${question.id}/answer`, { status: 409, body: { error: { code: 'already_answered' } } });
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet.getByRole('alert')).toHaveText(t('eAnswered'));
    await expect(sheet.getByLabel(t('fAns'))).toHaveValue('Sample answer fixture');
    stub.reply.delete(`POST ${ANA}/questions/${question.id}/answer`);

    // The record comes back answered, after the sheet has gone: the Answer button goes with it.
    const answered = { ...samplePatient('synthetic-patient-a')!, questions: [{ ...question, answer: 'Sample answer fixture', answered_by_name: 'Sample Worker', answered_at: '2026-11-23T03:00:00.000Z' }] };
    stub.reply.set(`GET ${ANA}`, { status: 200, body: answered });
    stub.delay.set(`GET ${ANA}`, 800);
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet).toHaveCount(0);
    await expect(answer).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeFocused();
    expect(stub.writes.at(-1)).toEqual({ method: 'POST', path: `${ANA}/questions/${question.id}/answer`, body: { answer: 'Sample answer fixture' } });
  });

  test('a write that finds the share stopped closes the sheet, and the list comes back without them (DB22)', async ({ page }) => {
    const stub = await withAna(page);
    await page.getByRole('button', { name: t('noteH') }).click();
    const sheet = page.getByRole('dialog', { name: t('noteH') });
    await sheet.getByLabel(t('fNotes')).fill('Sample note fixture');
    stub.patients = { ...sampleList(), counts: { all: 2, check: 0, feel: 1, ok: 1 }, patients: sampleList().patients.filter((p) => p.id !== 'synthetic-patient-a') };
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet).toHaveCount(0);
    await expect(row(page, 'Sample Ana')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Ben' })).toBeVisible();
  });

  test("a record's text shows as typed, markup included (T9)", async ({ page }) => {
    const stub = await stubApi(page.context(), WORKER);
    stub.patients = sampleList();
    const markup = '<img src=x onerror="document.title=1"><b>Sample</b>';
    const base = samplePatient('synthetic-patient-a')!;
    stub.reply.set(`GET ${ANA}`, { status: 200, body: { ...base, questions: [{ ...base.questions[0]!, text: markup }] } });
    await page.goto('/care/patients');
    await expect(page.locator('.c-detail').getByText(markup)).toBeVisible();
    await expect(page.locator('.c-detail img, .c-detail b')).toHaveCount(0);
    await page.getByRole('button', { name: t('ansBtn') }).click();
    await expect(page.getByRole('dialog').locator('.c-ansq')).toHaveText(markup);
  });

  for (const size of [
    { width: 390, height: 640 },
    { width: 320, height: 568 },
  ]) {
    test(`at ${size.width}px each sheet passes axe with Save in view (P:1110) @phone`, async ({ page }) => {
      await withAna(page, size);
      for (const [opener, title, save] of [
        [t('noteH'), t('noteH'), t('save')],
        [t('changeStage'), t('changeStage'), t('save')],
        [t('followBtn'), t('followBtn'), t('save')],
        [t('ansBtn'), t('ansH'), t('save')],
      ] as const) {
        await page.getByRole('button', { name: opener }).click();
        const sheet = page.getByRole('dialog', { name: title });
        await expect(sheet.getByRole('button', { name: save })).toBeInViewport();
        expect(await axe(page), title).toEqual([]);
        await sheet.getByRole('button', { name: t('cancel') }).click();
        await expect(sheet).toHaveCount(0);
      }
      await page.getByRole('button', { name: t('h1') }).click();
      await page.getByRole('button', { name: t('addPatient') }).click();
      const add = page.getByRole('dialog', { name: t('addPatient') });
      await add.getByRole('button', { name: t('tabScan') }).click();
      await expect(add.getByRole('button', { name: t('add') })).toBeInViewport();
      expect(await axe(page), 'add').toEqual([]);
    });
  }
});

/** The list as the Worker sorts it once Ana's treatment is completed: needs a check-in, on track, new, done (worker/routes/patients.ts ORDER). */
function resorted() {
  const list = sampleList();
  const [ana, ...rest] = list.patients;
  return { ...list, counts: { all: 3, check: 0, feel: 2, ok: 1 }, patients: [...rest, { ...ana!, status: 'done', open: false }] };
}

/** The list once Ana's share has stopped (DB22). */
const withoutAna = () => ({ ...sampleList(), counts: { all: 2, check: 0, feel: 1, ok: 1 }, patients: sampleList().patients.filter((p) => p.id !== 'synthetic-patient-a') });

/** The next GET of the list, or of one record, as the page receives it. */
const loads = (page: Page, path = '/worker/patients') => page.waitForResponse((response) => response.request().method() === 'GET' && new URL(response.url()).pathname === `/api/v1${path}`);

test.describe('the record and its sheets keep their patient (G2-6)', () => {
  /** Update stage to "Treatment completed" on Ana's record, and Save. */
  async function completeAna(page: Page) {
    await page.getByRole('button', { name: t('changeStage') }).click();
    const sheet = page.getByRole('dialog', { name: t('changeStage') });
    await sheet.getByRole('radio', { name: careStage.done.en }).click();
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet).toHaveCount(0);
  }

  test('a save that re-sorts the list leaves the record on its patient, and the next check-in goes to them', async ({ page }) => {
    const stub = await withAna(page);
    stub.patients = resorted();
    await completeAna(page);
    await expect(page.locator('.c-prow .c-pname')).toHaveText(['Sample Ben', 'Sample Cora', 'Sample Ana']);
    await expect(page.locator('.c-rhead h2')).toHaveText('Sample Ana');
    await expect(row(page, 'Sample Ana')).toHaveAttribute('aria-current', 'true');
    await expect(row(page, 'Sample Ben')).toHaveAttribute('aria-current', 'false');
    await page.getByRole('button', { name: t('followBtn') }).click();
    const sheet = page.getByRole('dialog', { name: t('followBtn') });
    await sheet.getByLabel(t('fFollowNote')).fill('Sample agreement fixture');
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet).toHaveCount(0);
    expect(stub.writes.at(-1)).toEqual({ method: 'POST', path: `${ANA}/check-ins`, body: { how: 'call', agreed: 'Sample agreement fixture' } });
  });

  test('a check-in opened before a slow reload lands, re-sorted behind it, still goes to its patient', async ({ page }) => {
    const stub = await withAna(page);
    stub.delay.set('GET /worker/patients', 3_000);
    stub.patients = resorted();
    await completeAna(page);
    await page.getByRole('button', { name: t('followBtn') }).click();
    const sheet = page.getByRole('dialog', { name: t('followBtn') });
    await sheet.getByLabel(t('fFollowNote')).fill('Sample agreement fixture');
    await expect(page.locator('.c-prow .c-pname')).toHaveText(['Sample Ben', 'Sample Cora', 'Sample Ana'], { timeout: 6_000 });
    const relisted = loads(page);
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet).toHaveCount(0);
    expect(stub.writes.at(-1)).toEqual({ method: 'POST', path: `${ANA}/check-ins`, body: { how: 'call', agreed: 'Sample agreement fixture' } });
    expect(stub.writes.filter((w) => w.path.startsWith('/worker/patients/synthetic-patient-b'))).toEqual([]);
    await relisted;
  });

  test("a sheet whose patient has left the list while it was open sends nothing, and closes; the list shows without them (DB22)", async ({ page }) => {
    const stub = await withAna(page);
    stub.delay.set('GET /worker/patients', 3_000);
    const reopened = loads(page, ANA);
    await completeAna(page);
    await reopened;
    // Her share stops while the list's reload is on its way.
    stub.patients = withoutAna();
    await page.getByRole('button', { name: t('followBtn') }).click();
    const sheet = page.getByRole('dialog', { name: t('followBtn') });
    await sheet.getByLabel(t('fFollowNote')).fill('Sample agreement fixture');
    await expect(row(page, 'Sample Ana')).toHaveCount(0, { timeout: 6_000 });
    const written = stub.writes.length;
    const relisted = loads(page);
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet).toHaveCount(0);
    await relisted;
    expect(stub.writes.length).toBe(written);
    await expect(page.locator('.c-prow .c-pname')).toHaveText(['Sample Ben', 'Sample Cora']);
  });

  test('a share that stops mid-sheet: Save writes to that patient only, and the sheet closes (DB22)', async ({ page }) => {
    const stub = await withAna(page);
    await page.getByRole('button', { name: t('noteH') }).click();
    const sheet = page.getByRole('dialog', { name: t('noteH') });
    await sheet.getByLabel(t('fNotes')).fill('Sample note fixture');
    stub.patients = withoutAna();
    await sheet.getByRole('button', { name: t('save') }).click();
    await expect(sheet).toHaveCount(0);
    await expect(row(page, 'Sample Ana')).toHaveCount(0);
    expect(stub.writes).toEqual([{ method: 'POST', path: `${ANA}/notes`, body: { notes: 'Sample note fixture' } }]);
  });

  for (const size of [
    { width: 1280, height: 800 },
    { width: 390, height: 640 },
  ]) {
    test(`at ${size.width}px each record sheet shows its patient's name first, and Add a patient shows none`, async ({ page }) => {
      const stub = await stubApi(page.context(), WORKER);
      stub.patients = sampleList();
      stub.notes = [{ id: 'synthetic-note-1', seen_on: '2026-11-22', place: null, seen_by: 'Sample Worker', notes: 'Sample worker note.', next_visit_on: null, mine: true }];
      await page.setViewportSize(size);
      await page.goto('/care/patients');
      if (size.width < 1024) await row(page, 'Sample Ana').click();
      await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeVisible();
      for (const [opener, title] of [
        [page.getByRole('button', { name: t('noteH') }), t('noteH')],
        [page.getByRole('button', { name: t('changeStage') }), t('changeStage')],
        [page.getByRole('button', { name: t('followBtn') }), t('followBtn')],
        [page.getByRole('button', { name: t('ansBtn') }), t('ansH')],
        [page.locator('.c-detail').getByRole('button', { name: myCare.remove.en, exact: true }), t('removeH')],
      ] as const) {
        await opener.click();
        const sheet = page.getByRole('dialog', { name: title });
        await expect(sheet.locator('.tb-sheet-body > :first-child')).toHaveText('Sample Ana');
        await expect(sheet).toHaveAccessibleDescription('Sample Ana');
        await sheet.getByRole('button', { name: t('cancel') }).click();
        await expect(sheet).toHaveCount(0);
      }
      if (size.width < 1024) await page.getByRole('button', { name: t('h1') }).click();
      await page.getByRole('button', { name: t('addPatient') }).click();
      const add = page.getByRole('dialog', { name: t('addPatient') });
      await expect(add.getByRole('button', { name: t('tabMine') })).toBeVisible();
      await expect(add).toHaveAccessibleDescription('');
      await expect(add.getByText('Sample Ana')).toHaveCount(0);
    });
  }
});

/** Tab until `target` has focus (a sheet keeps Tab inside it), or fail. WebKit, as Safari does,
    moves to buttons and links with Option+Tab (bars.spec.ts). */
async function tabTo(page: Page, target: Locator, max = 80) {
  const key = page.context().browser()?.browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab';
  for (let i = 0; i < max; i += 1) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press(key);
  }
  throw new Error(`Tab never reached ${target}`);
}

test.describe('My patients across the page (D12)', () => {
  test('works by keyboard alone: a chip, a pick, a check-in saved, and Escape closing a sheet (P:1111)', async ({ page }) => {
    const stub = await stubApi(page.context(), WORKER);
    stub.patients = sampleList();
    await page.goto('/care/patients');
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeVisible();

    const feel = page.getByRole('group', { name: t('filterAria') }).getByRole('button').nth(2);
    await tabTo(page, feel);
    await page.keyboard.press('Enter');
    await expect(feel).toHaveAttribute('aria-pressed', 'true');
    await tabTo(page, row(page, 'Sample Cora'));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Cora' })).toBeVisible();

    const follow = page.getByRole('button', { name: t('followBtn') });
    await tabTo(page, follow);
    await page.keyboard.press('Space');
    const sheet = page.getByRole('dialog', { name: t('followBtn') });
    await tabTo(page, sheet.getByLabel(t('fFollowNote')));
    await page.keyboard.type('Sample agreement fixture');
    await tabTo(page, sheet.getByRole('button', { name: t('save') }));
    await page.keyboard.press('Enter');
    await expect(sheet).toHaveCount(0);
    expect(stub.writes.at(-1)).toEqual({ method: 'POST', path: '/worker/patients/synthetic-patient-c/check-ins', body: { how: 'call', agreed: 'Sample agreement fixture' } });

    const note = page.getByRole('button', { name: t('noteH') });
    await tabTo(page, note);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: t('noteH') })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(note).toBeFocused();
  });

  test('after a log-out on another page, Back shows no record (T12)', async ({ page }) => {
    const stub = await stubApi(page.context(), WORKER);
    stub.patients = sampleList();
    await page.goto('/care/patients');
    await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeVisible();
    await page.goto('/care');
    await page.getByRole('button', { name: myCare.logout.en }).click();
    await expect.poll(() => stub.me).toBeNull();
    await page.goBack();
    await expect(page).toHaveURL(/\/care\/patients$/);
    await expect(page.getByText(t('gate'))).toBeVisible();
    await expect(page.getByText('Sample Ana')).toHaveCount(0);
  });

  test.describe('with the service worker on', () => {
    test.use({ serviceWorkers: 'allow' });
    test.skip(({ browserName }) => browserName === 'webkit', "In WebKit, Playwright can't route a service worker's own requests, so the stub can't answer them: these run in Chromium");

    test("keeps nothing on the device but the language, and caches no /api answer and no care page (T11)", async ({ page }) => {
      const stub = await stubApi(page.context(), WORKER);
      stub.patients = sampleList();
      await page.goto('/');
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
      await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
      await page.goto('/care/patients');
      await expect(page.getByRole('heading', { level: 2, name: 'Sample Ana' })).toBeVisible();
      await row(page, 'Sample Ben').click();
      await expect(page.getByRole('heading', { level: 2, name: 'Sample Ben' })).toBeVisible();
      const stored = await page.evaluate(() => ({ local: Object.keys(localStorage), session: Object.keys(sessionStorage) }));
      expect(stored.local.filter((key) => key !== 'tbph-lang')).toEqual([]);
      expect(stored.session).toEqual([]);
      const urls = await page.evaluate(async () => {
        const out: string[] = [];
        for (const name of await caches.keys()) for (const request of await (await caches.open(name)).keys()) out.push(new URL(request.url).pathname);
        return out;
      });
      expect(urls.length).toBeGreaterThan(0);
      expect(urls.filter((path) => /^\/api\/|^\/(?:fil\/)?care(?:\/|$)/.test(path) && !/^\/(?:fil\/)?care\/offline$/.test(path))).toEqual([]);
    });
  });
});
