// My care in a browser (the plan's C10; MY-CARE-PLAN 8.4): a care build (npm run test:care) with
// its API answered by tests/e2e/care/api.ts's synthetic fixtures. Every page is also watched for
// CSP violations and console errors (tests/e2e/fixtures.ts).
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { account } from '../../../src/content/account.ts';
import { careFeel, careStage, myCare } from '../../../src/content/mycare.ts';
import { offline } from '../../../src/content/offline.ts';
import { expect, test } from './fixtures.ts';
import { ADMIN, PATIENT, PATIENT_CODES, PIN, stubApi, WORKER } from './api.ts';

// A refused API call (401 signed out, 403 for a worker, 409 a number taken, 422 a field refused,
// 503 down) is logged by the browser as a failed load.
test.use({ expectedErrors: [/^Failed to load resource: the server responded with a status of (401|403|409|422|503)/] });

const en = (key: keyof typeof myCare) => myCare[key].en;
const fil = (key: keyof typeof myCare) => myCare[key].fil;

/** Once every fade and slide has finished: mid-animation, axe measures half-opaque text's contrast. */
async function settled(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
}

/** WCAG 2.2 AA rules, as axe tags them (qa.spec.ts). */
async function axe(page: Page, include?: string) {
  await settled(page);
  const builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
  const results = await (include ? builder.include(include) : builder).analyze();
  return results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(', ')}`);
}

/** Opens My care as the sample patient and waits for the record. */
async function openRecord(page: Page, path = '/care') {
  const stub = await stubApi(page.context());
  await page.goto(path);
  await expect(page.locator('.c-hero')).toBeVisible();
  return stub;
}

const sheet = (page: Page) => page.getByRole('dialog');
/** My records: its rows' Remove, not an unanswered question's, which has one too (MC20). */
const records = (page: Page) => page.locator('section[aria-labelledby="rec-h"]');

test.describe('the record', () => {
  test('shows in English, with the test banner and the emergency line @phone', async ({ page }) => {
    await openRecord(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(en('h1'));
    await expect(page.getByText('Hello, Sample Patient')).toBeVisible();
    await expect(page.locator('.tb-banner > span')).toHaveText(en('banner'));
    // The end of the page's: the last of the line's copies, as How I feel and Questions repeat it (MC37).
    await expect(page.getByText(en('safety')).last()).toBeVisible();
    await expect(page.locator('.c-dose .c-name')).toHaveText('Sample tablet');
    await expect(page.locator('.c-time').first()).toHaveText('6:00 AM');
    await expect(page.getByText('You missed a dose on Saturday, November 21')).toBeVisible();
    // The bar's width came through CSSOM, from the record.
    expect(await page.locator('.c-bar > span').evaluate((el) => (el as HTMLElement).style.width)).toBe('30%');
    await expect(page.getByRole('heading', { name: 'November 2026' })).toBeVisible();
    await expect(page.locator('.c-day[data-s="0"]')).toHaveCount(1);
    expect(await axe(page)).toEqual([]);
  });

  test('shows in Filipino on /fil/care', async ({ page }) => {
    await openRecord(page, '/fil/care');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fil');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(fil('h1'));
    await expect(page.locator('.tb-banner > span')).toHaveText(fil('banner'));
    await expect(page.getByText(fil('safety')).last()).toBeVisible();
    await expect(page.getByRole('button', { name: fil('take') })).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  for (const lang of ['en', 'fil'] as const) {
    test(`repeats the emergency line in How I feel and in Questions, but not in their sheets (MC37) (${lang})`, async ({ page }) => {
      await openRecord(page, lang === 'en' ? '/care' : '/fil/care');
      for (const card of ['feel-h', 'q-h']) await expect(page.locator(`section[aria-labelledby="${card}"]`).getByText(myCare.safety[lang])).toBeVisible();
      // The two cards' and the end of the page's.
      await expect(page.getByText(myCare.safety[lang])).toHaveCount(3);
      for (const opener of [myCare.feelAdd[lang], myCare.qAdd[lang]]) {
        await page.getByRole('button', { name: opener }).click();
        await expect(sheet(page)).toBeVisible();
        await expect(sheet(page).getByText(myCare.safety[lang])).toHaveCount(0);
        await sheet(page).getByRole('button', { name: myCare.cancel[lang] }).click();
        await expect(sheet(page)).toHaveCount(0);
      }
    });
  }

  test("marks today's dose, then undoes it @phone", async ({ page }) => {
    const stub = await openRecord(page);
    await page.getByRole('button', { name: en('take') }).click();
    await expect(page.getByText('Taken at 6:05 AM')).toBeVisible();
    await expect(page.locator('.c-mark')).toHaveAttribute('data-on', '1');
    // Focus moves to Undo, which carries the time it was taken (review a11y-2), and back to Mark.
    const undo = page.getByRole('button', { name: en('undo') });
    await expect(undo).toBeFocused();
    await expect(undo).toHaveAccessibleDescription('Taken at 6:05 AM');
    await undo.click();
    await expect(page.getByRole('button', { name: en('take') })).toBeFocused();
    expect(stub.writes.map((w) => `${w.method} ${w.path} ${JSON.stringify(w.body)}`)).toEqual([
      'PUT /care/doses/synthetic-time-1 {"dose_on":"2026-11-23"}',
      'DELETE /care/doses/synthetic-time-1 {"dose_on":"2026-11-23"}',
    ]);
  });

  test("Remove ends a medicine today; a failure shows W2's line, and focus then goes to Add (review)", async ({ page }) => {
    const stub = await openRecord(page);
    await page.getByRole('button', { name: en('tabM'), exact: true }).click();
    const end = '/care/medicines/synthetic-med-1/end';
    stub.fail.set(end, 503);
    await records(page).getByRole('button', { name: en('remove') }).click();
    // The lead's call (mycare-remove-copy): W2's line, since W1 says what was typed is kept.
    await expect(page.locator('[role="alert"][data-error="eMark"]')).toHaveText(en('eMark'));
    stub.fail.delete(end);
    await records(page).getByRole('button', { name: en('remove') }).click();
    await expect(page.getByRole('button', { name: en('addM') })).toBeFocused();
    await expect(page.locator('[role="alert"][data-error="eMark"]')).toHaveCount(0);
    expect(stub.writes.filter((w) => w.path === end).map((w) => w.body)).toEqual([{ ends_on: stub.record.today }, { ends_on: stub.record.today }]);
  });

  for (const to of ['another tab', "another medicine's Remove"] as const) {
    test(`with the reload slow, focus the person moves on from a medicine's Remove to ${to} stays where they put it once the record has reloaded`, async ({ page }) => {
      const stub = await openRecord(page);
      stub.entries['medicines']!.push({ id: 'synthetic-med-2', name: 'Sample syrup', amount: '5 mL', note: null, starts_on: '2026-10-01', ends_on: null, entered_by_role: 'patient', created_at: '2026-10-01T03:00:00.000Z', times: ['08:00', '20:00'] });
      await page.getByRole('button', { name: en('tabM'), exact: true }).click();
      const row = (name: string) => records(page).locator('.c-list > li').filter({ hasText: name });
      await expect(row('Sample syrup')).toBeVisible();
      stub.delay.set('GET /care', 1_500);
      const ended = page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/care/medicines/synthetic-med-1/end'));
      const reloaded = page.waitForResponse((response) => response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith('/api/v1/care'));
      await row('Sample tablet').getByRole('button', { name: en('remove') }).click();
      await ended;
      const target = to === 'another tab' ? page.getByRole('button', { name: en('tabR'), exact: true }) : row('Sample syrup').getByRole('button', { name: en('remove') });
      await target.focus();
      await reloaded;
      await page.waitForTimeout(300);
      await expect(target).toBeFocused();
      expect(stub.writes.map((w) => `${w.method} ${w.path}`)).toEqual(['POST /care/medicines/synthetic-med-1/end']);
    });
  }

  /** The medicines tab, listing the patient's own Sample tablet and `also`. */
  async function medicines(page: Page, also: Record<string, unknown>) {
    const stub = await stubApi(page.context());
    stub.entries['medicines'] = [...stub.entries['medicines']!, { id: 'synthetic-med-2', name: 'Sample syrup', amount: '5 mL', note: null, starts_on: '2026-10-01', ends_on: null, created_at: '2026-10-01T03:00:00.000Z', times: ['08:00', '20:00'], ...also }];
    await page.goto('/care');
    await expect(page.locator('.c-hero')).toBeVisible();
    await page.getByRole('button', { name: en('tabM'), exact: true }).click();
    return (name: string) => page.locator('.c-list > li').filter({ hasText: name });
  }

  test("each medicine's Remove is described by its row's times and name, as Stop sharing names its share (a11y)", async ({ page }) => {
    const row = await medicines(page, { entered_by_role: 'patient' });
    await expect(records(page).getByRole('button', { name: en('remove') })).toHaveCount(2);
    await expect(row('Sample tablet').getByRole('button', { name: en('remove') })).toHaveAccessibleDescription('6:00 AM Sample tablet');
    await expect(row('Sample syrup').getByRole('button', { name: en('remove') })).toHaveAccessibleDescription('8:00 AM, 8:00 PM Sample syrup');
    expect(await axe(page)).toEqual([]);
  });

  test('offers Remove only on the patient\'s own medicines, not on one a health worker entered (decision 4)', async ({ page }) => {
    const row = await medicines(page, { entered_by_role: 'worker' });
    await expect(row('Sample syrup')).toContainText('8:00 AM, 8:00 PM');
    await expect(row('Sample syrup').getByRole('button')).toHaveCount(0);
    await expect(row('Sample tablet').getByRole('button', { name: en('remove') })).toBeVisible();
    await expect(records(page).getByRole('button', { name: en('remove') })).toHaveCount(1);
  });

  for (const lang of ['en', 'fil'] as const) {
    test(`each medicine and visit says who added it: the patient or their health worker; a result doesn't (MC37) (${lang})`, async ({ page }) => {
      const stub = await stubApi(page.context());
      stub.entries['visits'] = [...stub.entries['visits']!, { id: 'synthetic-visit-2', seen_on: '2026-10-20', place: null, seen_by: 'Sample nurse', notes: 'Sample worker notes.', next_visit_on: null, author_role: 'worker', created_at: '2026-10-20T02:00:00.000Z' }];
      stub.entries['medicines'] = [...stub.entries['medicines']!, { id: 'synthetic-med-2', name: 'Sample syrup', amount: '5 mL', note: null, starts_on: '2026-10-01', ends_on: null, entered_by_role: 'worker', created_at: '2026-10-01T03:00:00.000Z', times: ['08:00', '20:00'] }];
      await page.goto(lang === 'en' ? '/care' : '/fil/care');
      await expect(page.locator('.c-hero')).toBeVisible();
      const meta = (name: string) => records(page).locator('.c-list > li').filter({ hasText: name }).locator('.c-entry-meta');
      await expect(meta('Sample notes.')).toHaveText(new RegExp(`, ${myCare.byYou[lang]}$`));
      await expect(meta('Sample worker notes.')).toHaveText(new RegExp(`, ${myCare.byHw[lang]}$`));
      // The visit's Remove is described by its date and place and its title, as before.
      await expect(records(page).getByRole('button', { name: myCare.remove[lang] })).toHaveAccessibleDescription(/^\S.* Sample nurse$/);
      await expect(records(page).getByRole('button', { name: myCare.remove[lang] })).not.toHaveAccessibleDescription(new RegExp(myCare.byYou[lang]));
      await page.getByRole('button', { name: myCare.tabR[lang], exact: true }).click();
      await expect(records(page).locator('.c-list > li')).toHaveCount(1);
      await expect(records(page).locator('.c-entry-meta')).not.toContainText(myCare.byYou[lang]);
      await page.getByRole('button', { name: myCare.tabM[lang], exact: true }).click();
      await expect(meta('Sample tablet')).toHaveText(new RegExp(`, ${myCare.byYou[lang]}$`));
      await expect(meta('Sample syrup')).toHaveText(new RegExp(`, ${myCare.byHw[lang]}$`));
      expect(await axe(page)).toEqual([]);
    });
  }

  for (const lang of ['en', 'fil'] as const) {
    test(`shows the failed state, and Try again loads it: a server failure gives W30's line, not the connection's, and the emergency line (${lang})`, async ({ page }) => {
      const stub = await stubApi(page.context());
      stub.fail.set('/care', 503);
      await page.goto(lang === 'en' ? '/care' : '/fil/care');
      await expect(page.getByRole('alert')).toContainText(account.eUnavailable[lang]);
      await expect(page.getByRole('alert')).not.toContainText(myCare.errText[lang]);
      // MC37: the emergency line on the failed view too.
      await expect(page.getByRole('alert').getByText(myCare.safety[lang])).toBeVisible();
      expect(await axe(page)).toEqual([]);
      stub.fail.delete('/care');
      await page.getByRole('button', { name: myCare.retry[lang] }).click();
      await expect(page.locator('.c-hero')).toBeVisible();
    });
  }

  test.describe('with no answer at all', () => {
    // An aborted request is logged by the browser as a failed load.
    test.use({ expectedErrors: [/^Failed to load resource/] });

    for (const lang of ['en', 'fil'] as const) {
      test(`keeps "check your connection", with the emergency line (${lang})`, async ({ page }) => {
        await stubApi(page.context());
        await page.route('**/api/v1/care', (route) => route.abort('internetdisconnected'));
        await page.goto(lang === 'en' ? '/care' : '/fil/care');
        await expect(page.getByRole('alert')).toContainText(myCare.errText[lang]);
        await expect(page.getByRole('alert')).not.toContainText(account.eUnavailable[lang]);
        await expect(page.getByRole('alert').getByText(myCare.safety[lang])).toBeVisible();
      });
    }
  });
});

test.describe('every signed-in state has the banner and the emergency line (P:785)', () => {
  for (const [who, me, line] of [
    ['a health worker', WORKER, en('docLede')],
    ['an admin (W4)', ADMIN, en('wrongRole')],
  ] as const) {
    test(who, async ({ page }) => {
      await stubApi(page.context(), me);
      await page.goto('/care');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(en('h1'));
      if (line) await expect(page.getByText(line)).toBeVisible();
      // A verified, active health worker has a way to their own page (MyCare.dc.html:73; phase D).
      await expect(page.getByRole('link', { name: en('goDoctor') })).toHaveCount(me === WORKER ? 1 : 0);
      await expect(page.locator('.tb-banner')).toBeVisible();
      await expect(page.getByText(en('safety'))).toBeVisible();
      await expect(page.getByRole('button', { name: en('logout') })).toBeVisible();
      await expect(page.locator('.c-hero')).toHaveCount(0);
    });
  }

  test('the account page, signed in', async ({ page }) => {
    await stubApi(page.context(), WORKER);
    await page.goto('/care/account');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.signedH.en);
    await expect(page.getByText('Signed in as Sample Worker.')).toBeVisible();
    await expect(page.getByRole('link', { name: account.goDoctor.en })).toHaveAttribute('href', '/care/patients');
    await expect(page.locator('.tb-banner')).toBeVisible();
    await expect(page.getByText(en('safety'))).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });
});

test.describe('sheets', () => {
  for (const size of [
    { width: 390, height: 640 },
    { width: 320, height: 568 },
  ]) {
    test(`How I feel fits a ${size.width}×${size.height} phone: the last choices scroll into reach, and Save stays in view (P:804) @phone`, async ({ page }) => {
      await page.setViewportSize(size);
      const stub = await openRecord(page);
      await page.getByRole('button', { name: en('feelAdd') }).click();
      await expect(sheet(page)).toBeVisible();
      for (const item of ['vision', 'other'] as const) {
        const option = sheet(page).getByRole('checkbox', { name: careFeel[item].en });
        await option.scrollIntoViewIfNeeded();
        await option.click();
        await expect(option).toHaveAttribute('aria-checked', 'true');
      }
      const save = sheet(page).getByRole('button', { name: en('save') });
      const box = await save.boundingBox();
      expect(box && box.y >= 0 && box.y + box.height <= size.height, 'Save in view').toBe(true);
      await save.click();
      await expect(sheet(page)).toHaveCount(0);
      expect(stub.writes.at(-1)).toEqual({ method: 'POST', path: '/care/feelings', body: { items: ['vision', 'other'] } });
      await expect(page.getByText(en('feelToday2'))).toBeVisible();
    });
  }

  test('"I feel fine" clears the others, and the others clear it', async ({ page }) => {
    await openRecord(page);
    await page.getByRole('button', { name: en('feelAdd') }).click();
    const fine = sheet(page).getByRole('checkbox', { name: careFeel.fine.en });
    const rash = sheet(page).getByRole('checkbox', { name: careFeel.rash.en });
    await rash.click();
    await fine.click();
    await expect(rash).toHaveAttribute('aria-checked', 'false');
    await rash.click();
    await expect(fine).toHaveAttribute('aria-checked', 'false');
  });

  test('a sheet opened as soon as the last one has gone shows, and starts empty (P:805)', async ({ page }) => {
    await openRecord(page);
    await page.getByRole('button', { name: en('wtAdd') }).click();
    await sheet(page).getByLabel(en('fKg')).fill('60');
    await sheet(page).getByRole('button', { name: en('cancel') }).click();
    await expect(sheet(page)).toHaveCount(0);
    await page.getByRole('button', { name: en('wtAdd') }).click();
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).getByRole('heading', { name: en('wtAdd') })).toBeFocused();
    await expect(sheet(page).getByLabel(en('fKg'))).toHaveValue('');
  });

  test('keeps what was typed when the server refuses, with the error in view', async ({ page }) => {
    const stub = await openRecord(page);
    stub.fail.set('/care/questions', 503);
    await page.getByRole('button', { name: en('qAdd') }).click();
    await sheet(page).getByLabel(en('fQ')).fill('Sample question two?');
    await sheet(page).getByRole('button', { name: en('save') }).click();
    // W1's line (MC1), in view; the sheet stays open with what was typed, and Save works again (P:801).
    await expect(sheet(page).getByRole('alert')).toHaveText(en('eSave'));
    await expect(sheet(page).getByRole('alert')).toBeInViewport();
    await expect(sheet(page).locator('form')).not.toHaveAttribute('aria-busy', 'true');
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).getByLabel(en('fQ'))).toHaveValue('Sample question two?');
    await expect(sheet(page).getByRole('button', { name: en('save') })).not.toHaveAttribute('aria-disabled', 'true');
  });

  test("checks the sheet's own rules before sending: the weight's range, the household's numbers", async ({ page }) => {
    const stub = await openRecord(page);
    await page.getByRole('button', { name: en('wtAdd') }).click();
    await sheet(page).getByLabel(en('fKg')).fill('400');
    await sheet(page).getByRole('button', { name: en('save') }).click();
    await expect(sheet(page).getByRole('alert')).toHaveText(en('eKg'));
    await sheet(page).getByLabel(en('fKg')).fill('54.6');
    await sheet(page).getByRole('button', { name: en('save') }).click();
    await expect(sheet(page)).toHaveCount(0);
    await page.getByRole('button', { name: en('homeAdd') }).click();
    await sheet(page).getByLabel(en('fHomeN')).fill('2');
    await sheet(page).getByLabel(en('fHome5')).fill('3');
    await sheet(page).getByRole('button', { name: en('save') }).click();
    await expect(sheet(page).getByRole('alert')).toHaveText(en('eHome5'));
    await sheet(page).getByLabel(en('fHome5')).fill('');
    await sheet(page).getByRole('button', { name: en('save') }).click();
    await expect(sheet(page)).toHaveCount(0);
    expect(stub.writes.filter((w) => w.method !== 'GET').map((w) => [w.path, w.body])).toEqual([
      ['/care/weights', { kg: 54.6 }],
      ['/care/household', { total: 2, under_5: 0, checked: 'none' }],
    ]);
  });

  test('pass axe, each sheet open', async ({ page }) => {
    await openRecord(page);
    const openers = [en('feelAdd'), en('whyBtn'), en('changeStage'), en('wtAdd'), en('addC'), en('qAdd'), en('homeAdd')];
    for (const name of openers) {
      await page.getByRole('button', { name }).click();
      // Once it has finished coming in: mid-fade, axe measures the contrast of half-opaque text.
      await expect(sheet(page)).toHaveCSS('opacity', '1');
      await expect(sheet(page)).toHaveCSS('transform', 'none');
      expect(await axe(page), name).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(sheet(page)).toHaveCount(0);
    }
    // The result and medicine sheets open from their records tabs: the select and the time field.
    for (const [tab, opener] of [
      [en('tabR'), en('addR')],
      [en('tabM'), en('addM')],
    ]) {
      await page.getByRole('button', { name: tab, exact: true }).click();
      await page.getByRole('button', { name: opener }).click();
      await expect(sheet(page)).toHaveCSS('opacity', '1');
      expect(await axe(page), opener).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(sheet(page)).toHaveCount(0);
    }
  });

  for (const lang of ['en', 'fil'] as const) {
    test(`at 320px the longest title (${lang}) wraps, and Cancel and Save keep their size (care-3)`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await openRecord(page, lang === 'en' ? '/care' : '/fil/care');
      // The consultation sheet's title is the longest in both languages.
      await page.getByRole('button', { name: myCare.addC[lang] }).click();
      await expect(sheet(page)).toHaveCSS('transform', 'none');
      const [cancel, title, save] = await sheet(page)
        .locator('.tb-sheet-head > *')
        .evaluateAll((elements) =>
          elements.map((element) => {
            const box = element.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(element);
            const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
            return { left: box.left, right: box.right, lines, overflows: element.scrollWidth > element.clientWidth + 1 };
          }),
        );
      // Cancel and Save on one line each, the title between them without overlap, nothing overflowing.
      expect([cancel.lines, save.lines]).toEqual([1, 1]);
      expect(cancel.right).toBeLessThanOrEqual(title.left);
      expect(title.right).toBeLessThanOrEqual(save.left);
      expect([cancel.overflows, title.overflows, save.overflows]).toEqual([false, false, false]);
      expect(cancel.left).toBeGreaterThanOrEqual(0);
      expect(save.right).toBeLessThanOrEqual(320);
    });
  }

  test('take focus from the keyboard, keep Tab inside, and give it back on Escape', async ({ page }) => {
    await openRecord(page);
    const opener = page.getByRole('button', { name: en('qAdd') });
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(sheet(page).getByRole('heading', { name: en('qAdd') })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(sheet(page).getByRole('button', { name: en('cancel') })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(sheet(page).getByLabel(en('fQ'))).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test('close on an Escape pressed as the sheet opens, before it takes focus', async ({ page }) => {
    await openRecord(page);
    const opener = page.getByRole('button', { name: en('qAdd') });
    await opener.focus();
    // Whether a sheet showed at all, so the test can't pass on a key that opened nothing.
    await page.evaluate(() => {
      new MutationObserver((_, observer) => {
        if (!document.querySelector('[role="dialog"]')) return;
        (window as unknown as { sheetSeen?: boolean }).sheetSeen = true;
        observer.disconnect();
      }).observe(document.body, { childList: true, subtree: true });
    });
    // No wait between the keys: the sheet listens from the moment it's on the page, not a frame
    // later. Listening a frame later lost about half the Escapes in patients.spec.ts's keyboard test.
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect(await page.evaluate(() => (window as unknown as { sheetSeen?: boolean }).sheetSeen)).toBe(true);
  });

  test('the stage is a radio group: one Tab stop, arrow keys choose', async ({ page }) => {
    await openRecord(page);
    await page.getByRole('button', { name: en('changeStage') }).click();
    const radios = sheet(page).getByRole('radio');
    await expect(radios).toHaveCount(4);
    await expect(sheet(page).getByRole('radio', { checked: true })).toHaveAttribute('tabindex', '0');
    await sheet(page).getByRole('radio', { checked: true }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(sheet(page).getByRole('radio', { checked: true })).toBeFocused();
    await expect(sheet(page).locator('[role="radio"][tabindex="0"]')).toHaveCount(1);
  });

  test.describe("the stage sheet offers four stages: Treatment completed is a health worker's to record (MC26), and a patient can't move off it (MC37)", () => {
    for (const lang of ['en', 'fil'] as const) {
      test(`lists the four a patient can choose, and under them who records Treatment completed (${lang})`, async ({ page }) => {
        await openRecord(page, lang === 'en' ? '/care' : '/fil/care');
        await page.getByRole('button', { name: myCare.changeStage[lang] }).click();
        const four = (['screening', 'testing', 'intensive', 'continuation'] as const).map((stage) => careStage[stage][lang]);
        const radios = sheet(page).getByRole('radio');
        await expect(radios).toHaveCount(4);
        for (const [i, label] of four.entries()) await expect(radios.nth(i)).toHaveAccessibleName(label);
        await expect(sheet(page).getByRole('radio', { name: careStage.done[lang] })).toHaveCount(0);
        await expect(sheet(page).locator('[role="radiogroup"] ~ p')).toHaveText(myCare.doneByHw[lang]);
        expect(await axe(page)).toEqual([]);
      });

      test(`at Treatment completed, set by a health worker, the line takes the place of Update my stage (${lang})`, async ({ page }) => {
        const stub = await stubApi(page.context());
        stub.record.stage = 'done';
        await page.goto(lang === 'en' ? '/care' : '/fil/care');
        await expect(page.locator('.c-hero')).toBeVisible();
        const card = page.locator('section[aria-labelledby="stage-h"]');
        await expect(card.locator('.c-stage')).toHaveText(careStage.done[lang]);
        await expect(card.getByText(myCare.doneByHw[lang])).toBeVisible();
        await expect(card.getByRole('button')).toHaveCount(0);
        await expect(page.getByRole('button', { name: myCare.changeStage[lang] })).toHaveCount(0);
        expect(stub.writes).toEqual([]);
      });
    }

    test('a change sent after a health worker recorded Treatment completed is refused: the sheet closes and the record shows "done"', async ({ page }) => {
      const stub = await openRecord(page);
      await page.getByRole('button', { name: en('changeStage') }).click();
      // Meanwhile, the health worker records Treatment completed.
      stub.record.stage = 'done';
      await sheet(page).getByRole('radio', { name: careStage.continuation.en }).click();
      await sheet(page).getByRole('button', { name: en('save') }).click();
      await expect(sheet(page)).toHaveCount(0);
      expect(stub.writes.filter((w) => w.path === '/care/stage').map((w) => w.body)).toEqual([{ stage: 'continuation' }]);
      const card = page.locator('section[aria-labelledby="stage-h"]');
      await expect(card.locator('.c-stage')).toHaveText(careStage.done.en);
      await expect(card.getByText(en('doneByHw'))).toBeVisible();
      await expect(page.getByRole('button', { name: en('changeStage') })).toHaveCount(0);
      // Nothing to try again: no error line.
      await expect(page.locator('[role="alert"]')).toHaveCount(0);
    });
  });
});

test.describe('signing in and out', () => {
  test('a wrong PIN shows the log-in error; the right one opens My care @phone', async ({ page }) => {
    const stub = await stubApi(page.context(), null);
    await page.goto('/care/account#login');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.h1Login.en);
    await page.getByLabel(account.phone.en).fill('0900 000 0001');
    await page.getByLabel(account.pin.en).fill('000000');
    await page.locator('form').getByRole('button', { name: account.login.en }).click();
    await expect(page.locator('[role="alert"][data-error="eLogin"]')).toHaveCount(1);
    await page.getByLabel(account.pin.en).fill(PIN);
    await page.locator('form').getByRole('button', { name: account.login.en }).click();
    await expect(page).toHaveURL(/\/care$/);
    await expect(page.locator('.c-hero')).toBeVisible();
    expect(stub.writes.filter((w) => w.path === '/auth/login').map((w) => w.body)).toEqual([
      { phone: '+639000000001', pin: '000000' },
      { phone: '+639000000001', pin: PIN },
    ]);
  });

  test('the number is checked before anything is sent', async ({ page }) => {
    const stub = await stubApi(page.context(), null);
    await page.goto('/care/account#login');
    await page.getByLabel(account.phone.en).fill('12345');
    await page.getByLabel(account.pin.en).fill(PIN);
    await page.locator('form').getByRole('button', { name: account.login.en }).click();
    await expect(page.getByRole('alert')).toHaveText(account.ePhone.en);
    await expect(page.getByLabel(account.phone.en)).toHaveAttribute('aria-invalid', 'true');
    expect(stub.writes).toEqual([]);
  });

  test('after logging out, Back shows no record (T12)', async ({ page }) => {
    await stubApi(page.context(), PATIENT);
    await page.goto('/care/account');
    await page.getByRole('link', { name: account.goCare.en }).click();
    await expect(page.locator('.c-hero')).toBeVisible();
    await page.getByRole('button', { name: en('logout') }).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(page.getByText(en('outLede'))).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.h1_1.en);
    await page.goForward();
    await expect(page.getByText(en('outLede'))).toBeVisible();
    await expect(page.getByText('Sample tablet')).toHaveCount(0);
  });

  test('a page the browser restores from memory after a log-out elsewhere shows no record (T12, P:846)', async ({ page }) => {
    // Playwright's Chromium keeps no pages in memory, so the restore is the event the browser sends.
    const restored = () => page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    const stub = await openRecord(page);
    stub.me = null;
    await restored();
    await expect(page.getByText(en('outLede'))).toBeVisible();
    await expect(page.getByText('Sample tablet')).toHaveCount(0);
    await expect(page.getByText('Hello, Sample Patient')).toHaveCount(0);

    stub.me = WORKER;
    await page.goto('/care/account');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.signedH.en);
    stub.me = null;
    await restored();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.h1_1.en);
    await expect(page.getByText('Sample Worker')).toHaveCount(0);
  });

  // A 403 and then a 401 from GET /me (notRecord): the session changed, then ended, between the two
  // requests. Signed out as on any 401, so an open sheet goes too (T12). The signed-out view draws no
  // sheet either way; what shows one left open is My QR code asking for its next code, a minute
  // before the first expires.
  for (const [part, path, pattern] of [
    ['the record', '/care', '**/api/v1/care'],
    ['a records tab', '/care/records', '**/api/v1/care/records**'],
  ] as const) {
    test(`a 403 for ${part} whose GET /me answers 401 signs out, and the open sheet goes with it (T12)`, async ({ page }) => {
      await page.clock.install();
      const stub = await openRecord(page);
      await expect(page.getByText('Sample nurse', { exact: true })).toBeVisible();
      // The request waits until My QR code's sheet is open on its first code.
      let release!: () => void;
      const held = new Promise<void>((done) => {
        release = () => done();
      });
      await page.route(pattern, async (route) => {
        await held;
        await route.fallback();
      });
      stub.fail.set(`GET ${path}`, 403);
      if (path === '/care') await page.getByRole('button', { name: en('take') }).click();
      else await page.getByRole('button', { name: en('tabR'), exact: true }).click();
      await page.getByRole('button', { name: en('showQr') }).click();
      await expect(sheet(page).locator('.c-codebig')).toHaveText(PATIENT_CODES[0]!);
      stub.me = null;
      release();
      await expect(page.getByText(en('outLede'))).toBeVisible();
      await expect(sheet(page)).toHaveCount(0);
      await expect(page.getByText('Sample tablet')).toHaveCount(0);
      // The page's effects first, which Preact runs after a frame, on the test's clock; then past
      // the minute before the first code expires.
      await page.clock.runFor(1_000);
      await page.clock.fastForward('10:00');
      await page.waitForTimeout(500);
      expect(stub.writes.filter((w) => w.path === '/care/patient-code')).toHaveLength(1);
    });
  }

  test('nothing is stored on the device but the language (P:840)', async ({ page }) => {
    await openRecord(page);
    await page.getByRole('button', { name: en('take') }).click();
    await page.getByRole('button', { name: en('qAdd') }).click();
    await sheet(page).getByLabel(en('fQ')).fill('Sample question three?');
    await sheet(page).getByRole('button', { name: en('save') }).click();
    await expect(sheet(page)).toHaveCount(0);
    const stored = await page.evaluate(async () => ({
      local: Object.keys(localStorage).filter((key) => key !== 'tbph-lang'),
      session: Object.keys(sessionStorage),
      databases: ((await indexedDB.databases?.()) ?? []).map((db) => db.name),
      cookies: document.cookie,
    }));
    expect(stored).toEqual({ local: [], session: [], databases: [], cookies: '' });
  });
});

test.describe('signing up (C11)', () => {
  /** Next, then the next step's heading has focus. */
  async function next(page: Page, heading: string) {
    await page.getByRole('button', { name: account.next.en }).click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeFocused();
  }

  async function toStep5(page: Page) {
    await page.goto('/care/account');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.h1_1.en);
    await page.getByLabel(account.name.en).fill('Sample New Patient');
    await next(page, account.h1_2.en);
    await page.getByLabel(account.phone.en).fill('0900 000 0002');
    await next(page, account.h1_3.en);
    // The alpha's test-code hint follows where the code went (W17, MC5); this build isn't production.
    await expect(page.getByText(`Sent to 0900 000 0002. ${account.testCode.en}`)).toBeVisible();
    await page.getByLabel(account.otp.en).fill('246810');
    await next(page, account.h1_4.en);
    await page.getByLabel(account.pin.en).fill(PIN);
    await next(page, account.h1_5.en);
  }

  test('a patient signs up in five steps, each heading taking focus, and lands in My care', async ({ page }) => {
    const stub = await stubApi(page.context(), null);
    await toStep5(page);
    const create = page.getByRole('button', { name: account.create.en });
    // This build isn't production: the consent shows the test version's draft marker (MC6), and the
    // privacy link opens the test version's note in place (MC7).
    await expect(page.getByRole('checkbox', { name: account.consent.en }).locator('.c-draft')).toHaveText(account.consentDraft.en);
    await expect(page.getByText(account.privacyNote.en)).toBeHidden();
    await page.getByText(account.privacy.en).click();
    await expect(page.getByText(account.privacyNote.en)).toBeVisible();
    await create.click();
    await expect(page.getByRole('alert')).toHaveText(account.eConsent.en);
    await page.getByRole('checkbox', { name: account.consent.en }).click();
    await create.click();
    // The 18 or older tick (W16, MC4).
    await expect(page.getByRole('alert')).toHaveText(account.eAdult.en);
    await page.getByRole('checkbox', { name: account.adult.en }).click();
    await create.click();
    await expect(page).toHaveURL(/\/care$/);
    await expect(page.locator('.c-hero')).toBeVisible();
    expect(stub.writes.map((w) => [w.path, w.body])).toEqual([
      ['/auth/code', { phone: '+639000000002', purpose: 'signup' }],
      ['/auth/signup', { phone: '+639000000002', code: '246810', role: 'patient', display_name: 'Sample New Patient', pin: PIN, consent: { notice_version: 'care-draft-1' }, adult: true, lang: 'en' }],
    ]);
  });

  test('a refusal goes back to the step that owns it, with everything typed kept', async ({ page }) => {
    const stub = await stubApi(page.context(), null);
    stub.reply.set('/auth/signup', { status: 409, body: { error: { code: 'phone_taken' } } });
    await toStep5(page);
    await page.getByRole('checkbox', { name: account.consent.en }).click();
    await page.getByRole('checkbox', { name: account.adult.en }).click();
    await page.getByRole('button', { name: account.create.en }).click();
    await expect(page.getByRole('heading', { level: 1, name: account.h1_2.en })).toBeFocused();
    await expect(page.locator('[role="alert"][data-error="ePhoneTaken"]')).toHaveCount(1);
    await expect(page.getByLabel(account.phone.en)).toHaveValue('0900 000 0002');
    await expect(page.getByLabel(account.phone.en)).toHaveAttribute('aria-invalid', 'true');
    // Back to step 1: the name is still there.
    await page.getByRole('button', { name: account.back.en }).click();
    await expect(page.getByLabel(account.name.en)).toHaveValue('Sample New Patient');
  });

  test('the sign-up code is kept only while the server cannot have spent it (review acc-signup-code-lost-1)', async ({ page }) => {
    const stub = await stubApi(page.context(), null);
    const codes = () => stub.writes.filter((w) => w.path === '/auth/code').length;
    // A 422 on a typed field comes before the code check: the same number keeps its code.
    stub.reply.set('/auth/signup', { status: 422, body: { error: { code: 'validation', fields: { display_name: 'invalid' } } } });
    await toStep5(page);
    await page.getByRole('checkbox', { name: account.consent.en }).click();
    await page.getByRole('checkbox', { name: account.adult.en }).click();
    await page.getByRole('button', { name: account.create.en }).click();
    await expect(page.getByRole('heading', { level: 1, name: account.h1_1.en })).toBeFocused();
    await next(page, account.h1_2.en);
    await next(page, account.h1_3.en);
    expect(codes()).toBe(1);
    // A number taken comes after it: the code is spent, so the next pass through step 2 sends another.
    stub.reply.set('/auth/signup', { status: 409, body: { error: { code: 'phone_taken' } } });
    await next(page, account.h1_4.en);
    await next(page, account.h1_5.en);
    await page.getByRole('button', { name: account.create.en }).click();
    await expect(page.getByRole('heading', { level: 1, name: account.h1_2.en })).toBeFocused();
    await next(page, account.h1_3.en);
    expect(codes()).toBe(2);
  });

  test("after a health worker signs up and logs out, the next sign-up starts empty (review priv-1)", async ({ page }) => {
    await stubApi(page.context(), null);
    await page.goto('/care/account');
    await page.getByRole('radio', { name: new RegExp(account.rDoctor.en) }).click();
    await page.getByLabel(account.name.en).fill('Sample Worker');
    await page.getByLabel(account.invite.en).fill('SAMPLE-INVITE');
    await next(page, account.h1_2.en);
    await page.getByLabel(account.phone.en).fill('0900 000 0003');
    await next(page, account.h1_3.en);
    await page.getByLabel(account.otp.en).fill('246810');
    await next(page, account.h1_4.en);
    await page.getByLabel(account.pin.en).fill(PIN);
    await next(page, account.h1_5.en);
    await page.getByRole('checkbox', { name: account.consent.en }).click();
    await page.getByRole('checkbox', { name: account.adult.en }).click();
    await page.getByRole('button', { name: account.create.en }).click();
    // A health worker not verified yet stays on the panel, with no way to My patients (T5).
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.signedH.en);
    await expect(page.getByRole('link', { name: account.goDoctor.en })).toHaveCount(0);
    await page.getByRole('button', { name: account.logout.en, exact: true }).click();
    await page.getByRole('button', { name: account.segNew.en }).click();
    await expect(page.getByLabel(account.name.en)).toHaveValue('');
    await expect(page.getByRole('radio', { checked: true })).toHaveAccessibleName(new RegExp(account.rPatient.en));
    await expect(page.getByLabel(account.invite.en)).toHaveCount(0);
  });

  test('a health worker needs an invitation code', async ({ page }) => {
    const stub = await stubApi(page.context(), null);
    await page.goto('/care/account');
    await page.getByRole('radio', { name: new RegExp(account.rDoctor.en) }).click();
    await page.getByLabel(account.name.en).fill('Sample Worker');
    await page.getByRole('button', { name: account.next.en }).click();
    await expect(page.getByRole('alert')).toHaveText(account.eCode.en);
    await expect(page.getByLabel(account.invite.en)).toHaveAttribute('aria-invalid', 'true');
    expect(stub.writes).toEqual([]);
  });

  test('every step passes axe', async ({ page }) => {
    await stubApi(page.context(), null);
    await page.goto('/care/account');
    // Step 1 is read once it shows, as toStep5 waits for it: the panel fades in only when the
    // signed-out answer comes, and axe reading its colours mid-fade failed some full runs on a
    // busy machine (phase F).
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.h1_1.en);
    const check = async (label: string) => {
      await settled(page);
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`), label).toEqual([]);
    };
    await check('step 1');
    await page.getByLabel(account.name.en).fill('Sample New Patient');
    await next(page, account.h1_2.en);
    await check('step 2');
    await page.getByLabel(account.phone.en).fill('0900 000 0002');
    await next(page, account.h1_3.en);
    await check('step 3');
    await page.getByLabel(account.otp.en).fill('246810');
    await next(page, account.h1_4.en);
    await check('step 4');
    await page.getByLabel(account.pin.en).fill(PIN);
    await next(page, account.h1_5.en);
    await check('step 5');
  });
});

test.describe("My care's offline page (6.4, W15)", () => {
  for (const [path, lang] of [
    ['/care/offline', 'en'],
    ['/fil/care/offline', 'fil'],
  ] as const) {
    test(`shows the emergency line after the offline line (MC37) (${lang})`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(offline.h1[lang]);
      await expect(page.getByText(myCare.offline[lang])).toBeVisible();
      await expect(page.locator('.notice-head > p')).toHaveText([myCare.offline[lang], myCare.safety[lang]]);
      expect(await axe(page)).toEqual([]);
    });
  }
});

test.describe('with the service worker on', () => {
  test.use({ serviceWorkers: 'allow' });
  // In WebKit, Playwright can't route a service worker's own requests, so the stub can't answer
  // them, and offline WebKit asks the public service worker for the manifest, which it hasn't saved
  // (a public-site finding, phase F). These run in Chromium.
  test.skip(({ browserName }) => browserName === 'webkit', "In WebKit, Playwright can't route a service worker's own requests: these run in Chromium");

  test("offline, a care page shows My care's offline page, in its language (6.4, W15)", async ({ page }) => {
    await stubApi(page.context(), PATIENT);
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await page.context().setOffline(true);
    for (const [path, lang] of [
      ['/care', 'en'],
      ['/fil/care/account', 'fil'],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(offline.h1[lang]);
      await expect(page.getByText(myCare.offline[lang])).toBeVisible();
      // MC37: the emergency line, from the precache alone.
      await expect(page.getByText(myCare.safety[lang])).toBeVisible();
      await expect(page.locator('.c-hero, .c-form')).toHaveCount(0);
    }
    await page.context().setOffline(false);
  });

  test('saves no /api answer and no /care page (T11)', async ({ page }) => {
    await stubApi(page.context(), PATIENT);
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await page.goto('/care');
    await expect(page.locator('.c-hero')).toBeVisible();
    await page.goto('/care/account');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const urls = await page.evaluate(async () => {
      const out: string[] = [];
      for (const name of await caches.keys()) for (const request of await (await caches.open(name)).keys()) out.push(new URL(request.url).pathname);
      return out;
    });
    expect(urls.length).toBeGreaterThan(0);
    // Nothing of the API or the care pages, but the offline page, which holds no data (6.4).
    expect(urls.filter((path) => /^\/api\/|^\/(?:fil\/)?care(?:\/|$)/.test(path) && !/^\/(?:fil\/)?care\/offline$/.test(path))).toEqual([]);
  });
});
