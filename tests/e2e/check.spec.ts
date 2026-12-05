// Step 7: the symptom check (PLAN §5). Synthetic answers only.
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { check } from '../../src/content/check.ts';
import { expect, test } from './fixtures.ts';

const h1 = (page: Page) => page.locator('main h1');
const next = (page: Page) => page.locator('.next-bar button');

/** Ticks an option by its label and presses Next. */
async function answer(page: Page, ...labels: string[]) {
  for (const label of labels) await page.locator('.check-choice', { hasText: new RegExp(`^${label.replace(/[()]/g, '\\$&')}`) }).first().click();
  await next(page).click();
}

async function start(page: Page, path = '/check') {
  await page.goto(path);
  await page.getByRole('button', { name: path.startsWith('/fil') ? 'Simulan' : 'Start' }).click();
  await expect(h1(page)).toBeFocused();
}

/** WCAG contrast of a text colour on a fill (rgba) laid over an opaque colour, all as computed. */
function contrastOver(text: string, fill: string, under: string) {
  const parse = (colour: string) => colour.match(/[\d.]+/g)!.map(Number);
  const [f, u] = [parse(fill), parse(under)];
  const alpha = f[3] ?? 1;
  const lum = (rgb: number[]) =>
    rgb
      .slice(0, 3)
      .map((v) => v / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [hi, lo] = [lum(parse(text)), lum([0, 1, 2].map((i) => f[i] * alpha + u[i] * (1 - alpha)))].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

test.describe('flow', () => {
  test('intro, then one question per screen with focus on each title (--title since V38; Q10 had TB red)', async ({ page }) => {
    await page.goto('/check');
    await expect(h1(page)).toHaveText('Check your symptoms');
    // The v8 pack's intro: a full stop where the em dash was (V8).
    await expect(page.locator('main')).toContainText('This is not a diagnosis. Only a test can tell whether you have TB.');
    await expect(page.locator('.privacy-row')).toHaveText("Your answers stay on your device. We don't save or send them.");
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(h1(page)).toHaveText('Who are you checking for?');
    await expect(h1(page)).toBeFocused();
    await expect(h1(page)).toHaveCSS('color', 'rgb(29, 29, 31)'); // --title (V38; Q10 had TB red)
    await expect(page.locator('.progress-label')).toHaveText('Step 1 of 6');
    await expect(page.locator('.question-hint')).toHaveText('Choose one answer.');

    await next(page).click();
    await expect(page.getByRole('alert')).toHaveText('Choose one answer to continue.');
    await answer(page, 'Myself');
    await expect(h1(page)).toHaveText('Right now, is there any of these?');
    await expect(h1(page)).toBeFocused();
    await next(page).click();
    await expect(page.getByRole('alert')).toHaveText('Choose at least one answer, or “None of these”.');
  });

  test('result A: a 2-week cough, with steps, the route button and the card', async ({ page }) => {
    await start(page);
    await answer(page, 'Myself');
    await answer(page, 'None of these');
    await answer(page, 'Cough, with or without phlegm');
    await answer(page, 'No');
    await expect(h1(page)).toHaveText('Did a chest X-ray in the past year show something that might be TB?');
    await answer(page, "I'm not sure");
    await expect(next(page)).toHaveText('See my result');
    await answer(page, 'None of these');

    await expect(h1(page)).toHaveText('Get tested for TB this week.');
    await expect(h1(page)).toBeFocused();
    await expect(page.locator('.result-steps li')).toHaveCount(3);
    await expect(page.locator('.result-notes li')).toHaveText(['iNot sure about an old X-ray? Bring the result with you, or ask whether you need a new one.']);
    await expect(page.getByRole('link', { name: 'Plan my route to a test' })).toHaveAttribute('href', '/?need=all');
    await expect(page.locator('.result-foot')).toContainText('Medical review: [partner clinicians, pending].');
    await expect(page.locator('#card-title')).toHaveText('My TB check: show this to the health worker');
    const card = page.locator('.patient-card');
    await expect(card.locator('dt')).toHaveText(['Date', 'Checked for', 'Symptoms for 2 weeks or more', 'Blood in phlegm', 'Recent symptoms', 'Chest X-ray answer', 'Risk factors', 'Recommended next step']);
    await expect(card.locator('dd').nth(1)).toHaveText('Myself (15 or older)');
    await expect(card.locator('dd').nth(2)).toHaveText('Cough, with or without phlegm');
    await expect(card.locator('dd').nth(4)).toHaveText('Not asked');
    await expect(card.locator('dd').nth(7)).toHaveText('Get tested for TB this week.');
  });

  test('urgent: a danger sign goes straight to the Film screen, and Back returns', async ({ page }) => {
    await start(page);
    await answer(page, 'Myself');
    await answer(page, 'Severe difficulty breathing');
    await expect(h1(page)).toHaveText('Get emergency care now.');
    await expect(h1(page)).toBeFocused();
    await expect(page.locator('.check-stage')).toHaveCSS('background-color', 'rgb(14, 26, 34)');
    await expect(page.locator('.urgent-call')).toHaveText('Call 911');
    await expect(page.locator('.urgent-call')).toHaveAttribute('href', 'tel:911');
    await expect(page.locator('.patient-card')).toHaveCount(0);
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(h1(page)).toHaveText('Right now, is there any of these?');
  });

  // Over the Film the light glass darkened and the current tab's label fell to about 4.0:1 (the
  // review, 20 Nov 2026): while the Film shows, the header and tab bar are solid, as V18 does over
  // the Places map, in light and dark; more contrast keeps the Ink edge.
  test('urgent: over the Film the header and tab bar are solid in light and dark, the current tab reads at 4.5:1, and Back brings the glass back', async ({ page }) => {
    const glass = page.locator('.site-header-glass');
    const bar = page.locator('.tab-bar');
    await page.setViewportSize({ width: 390, height: 844 });
    await start(page);
    await expect(bar).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.78)');
    await answer(page, 'Myself');
    await answer(page, 'Severe difficulty breathing');
    await expect(h1(page)).toHaveText('Get emergency care now.');
    await expect(bar).toBeVisible();
    for (const [scheme, surface, rule, ink] of [
      // Surface, Rule and Ink: the calm colours (V38).
      ['light', 'rgb(255, 255, 255)', 'rgb(209, 209, 214)', 'rgb(29, 29, 31)'],
      ['dark', 'rgb(28, 28, 30)', 'rgb(56, 56, 58)', 'rgb(245, 245, 247)'],
    ] as const) {
      await page.emulateMedia({ colorScheme: scheme, contrast: 'no-preference' });
      for (const [element, edge] of [[glass, 'border-bottom-color'], [bar, 'border-top-color']] as const) {
        await expect(element).toHaveCSS('background-color', surface);
        await expect(element).toHaveCSS(edge, rule);
        await expect(element).toHaveCSS('backdrop-filter', 'none');
      }
      const [label, pill] = await bar.locator('a[aria-current]').evaluate((a) => [getComputedStyle(a).color, getComputedStyle(a).backgroundColor]);
      expect(contrastOver(label, pill, surface), `the current tab in ${scheme}`).toBeGreaterThanOrEqual(4.5);
      await page.emulateMedia({ colorScheme: scheme, contrast: 'more' });
      await expect(glass).toHaveCSS('border-bottom-color', ink);
      await expect(bar).toHaveCSS('border-top-color', ink);
      await expect(bar).toHaveCSS('background-color', surface);
    }
    await page.emulateMedia({ colorScheme: 'light', contrast: 'no-preference' });
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(h1(page)).toHaveText('Right now, is there any of these?');
    await expect(bar).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.78)');
    await expect(bar).not.toHaveCSS('backdrop-filter', 'none');
  });

  test('a child path: no blood or X-ray questions; result D with the child and recent notes', async ({ page }) => {
    await start(page);
    await answer(page, 'A child');
    await expect(page.locator('.progress-label')).toHaveText('Step 2 of 4');
    await answer(page, 'None of these');
    await expect(h1(page)).toHaveText('For 2 weeks or more, has the child had any of these?');
    await answer(page, 'None of these');
    await expect(h1(page)).toHaveText('Does the child have a cough, fever or weight loss right now, even if it started less than 2 weeks ago?');
    await answer(page, 'Yes');
    await expect(h1(page)).toHaveText('Do any of these apply?');
    await answer(page, 'None of these');
    await expect(h1(page)).toHaveText('No signs of TB right now.');
    await expect(page.locator('.result-notes li span:last-child')).toHaveText([
      'Bring the child to your health center or a pediatrician, and mention anyone at home who has TB.',
      'Your symptoms started recently. If they last 2 weeks or more, get tested.',
    ]);
    await expect(page.getByRole('link', { name: 'Plan my route to a test' })).toHaveCount(0);
    await expect(page.locator('.patient-card dd').nth(3)).toHaveText('Not asked');
  });

  test('switching to the child path clears earlier answers', async ({ page }) => {
    await start(page);
    await answer(page, 'Myself');
    await answer(page, 'None of these');
    await page.locator('.check-choice', { hasText: 'Night sweats' }).click();
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Back' }).click();
    await answer(page, 'A child');
    await next(page).click();
    await expect(page.getByRole('alert')).toBeVisible(); // nothing carried over on the danger question
    await answer(page, 'None of these');
    await expect(page.locator('.check-choice input:checked')).toHaveCount(0);
    await expect(page.locator('.check-choice')).toContainText(['Cough or wheezing that isn\'t getting better']);
  });

  test('Next sits above the tab bar at 390px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await start(page);
    const button = await next(page).boundingBox();
    const tabs = await page.locator('.tab-bar').boundingBox();
    expect(button!.y + button!.height).toBeLessThanOrEqual(tabs!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test('switches language in place, keeping the answers', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await start(page);
    await answer(page, 'Another adult');
    await page.locator('.check-choice', { hasText: 'Very drowsy' }).click();
    await page.evaluate(() => ((window as unknown as { stayed: boolean }).stayed = true));
    await page.locator('.site-header [data-lang-link="fil"]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fil');
    expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
    expect(new URL(page.url()).pathname).toBe('/fil/check');
    await expect(h1(page)).toHaveText('Sa ngayon, mayroon ba nito?');
    await expect(page.locator('.question-other')).toHaveText('Sagutin para sa taong sinusuri mo.');
    await expect(page.locator('.check-choice.is-on')).toHaveText(/Sobrang antok, nalilito o mahirap gisingin/);
  });
});

test.describe('privacy (PLAN §4.5)', () => {
  test('after Start: nothing leaves the origin, no request carries an answer, nothing is stored', async ({ page }) => {
    await page.goto('/check');
    await page.waitForLoadState('networkidle');
    const storageBefore = await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }));
    const requests: { url: string; body: string }[] = [];
    page.on('request', (r) => requests.push({ url: r.url(), body: r.postData() ?? '' }));

    await page.getByRole('button', { name: 'Start' }).click();
    await answer(page, 'Myself');
    await answer(page, 'None of these');
    await answer(page, 'Night sweats', 'Fever with no clear cause');
    await answer(page, 'Yes');
    await answer(page, 'Yes');
    await answer(page, 'Has HIV', 'Has diabetes');
    await expect(h1(page)).toHaveText('Get tested for TB this week.');

    const origin = new URL(page.url()).origin;
    for (const r of requests) {
      expect(new URL(r.url).origin, `request to ${r.url}`).toBe(origin);
      for (const word of ['sweats', 'fever', 'hiv', 'diabetes', 'blood', 'xray', 'self']) {
        expect(`${r.url} ${r.body}`.toLowerCase()).not.toContain(word);
      }
    }
    expect(page.url()).toBe(`${origin}/check`);
    expect(await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }))).toBe(storageBefore);
    expect(await page.evaluate(async () => (await indexedDB.databases?.())?.length ?? 0)).toBe(0);
    expect(await page.evaluate(async () => (await caches.keys()).length)).toBe(0);
  });
});

test.describe('the summary', () => {
  async function toResultA(page: Page) {
    await start(page);
    await answer(page, 'Myself');
    await answer(page, 'None of these');
    await answer(page, 'Cough, with or without phlegm');
    await answer(page, 'No');
    await answer(page, 'No');
    await answer(page, 'None of these');
    await expect(h1(page)).toHaveText('Get tested for TB this week.');
  }

  test('prints only the card', async ({ page }) => {
    await toResultA(page);
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.patient-card')).toBeVisible();
    await expect(page.locator('.result-main')).toBeHidden();
    await expect(page.locator('.card-actions')).toBeHidden();
    await expect(page.locator('.site-header')).toBeHidden();
    await expect(page.locator('.site-footer')).toBeHidden();
    await expect(page.locator('.card-privacy')).toBeHidden();
  });

  test('saves the card as a PNG with a neutral name', async ({ page }) => {
    await toResultA(page);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save as image' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('tbph-summary.png');
    const bytes = readFileSync((await file.path())!);
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    await expect(page.locator('.saved-msg')).toHaveText('Your summary was saved as an image.');
  });

  test('on a touch phone, offers the share sheet instead (share stubbed)', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'Touch and pointer emulation checked in Chromium.');
    const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } });
    const page = await context.newPage();
    await page.addInitScript(() => {
      const w = window as unknown as { shared: string[] };
      w.shared = [];
      Object.defineProperty(navigator, 'canShare', { value: () => true });
      Object.defineProperty(navigator, 'share', { value: async (data: { files: File[] }) => void w.shared.push(...data.files.map((f) => `${f.name} ${f.type}`)) });
    });
    await toResultA(page);
    await page.getByRole('button', { name: 'Save my summary' }).click();
    await expect(page.locator('.saved-msg')).toHaveText('Your summary was saved as an image.');
    expect(await page.evaluate(() => (window as unknown as { shared: string[] }).shared)).toEqual(['tbph-summary.png image/png']);
    await context.close();
  });
});

test.describe('an unanswered question (audit B3)', () => {
  // The adult risk step and the child symptoms step: long lists, so the error starts below the fold.
  const paths = {
    adultRisk: [check.opt_who_self, check.none, check.opt_symAdult_cough, check.no, check.opt_xray_no],
    childSymptoms: [check.opt_who_child, check.none],
  };

  for (const lang of ['en', 'fil'] as const) {
    for (const [name, steps] of Object.entries(paths)) {
      test(`${name} in ${lang}: the error comes into view above Next and describes the group`, async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(lang === 'fil' ? '/fil/check' : '/check');
        await page.getByRole('button', { name: check.start[lang] }).click();
        for (const step of steps) {
          const title = await h1(page).textContent();
          await page.locator('.check-choice', { hasText: step[lang] }).first().click();
          await next(page).click();
          // Each question scrolls to the top and focuses its title once shown.
          await expect(h1(page)).not.toHaveText(title!);
          await expect(h1(page)).toBeFocused();
        }
        await next(page).click();
        const error = page.locator('#q-error');
        await expect(error).toHaveAttribute('role', 'alert');
        const bar = (await page.locator('.next-bar').boundingBox())!;
        await expect.poll(async () => {
          const box = (await error.boundingBox())!;
          return box.y >= 0 && box.y + box.height <= bar.y;
        }).toBe(true);
        await expect(page.locator('.question-options')).toHaveAttribute('aria-describedby', 'q-hint q-error');

        // A second failed tap replaces the alert, so it is announced again.
        await error.evaluate((el) => el.setAttribute('data-first', ''));
        await next(page).click();
        await expect(page.locator('#q-error')).toBeVisible();
        await expect(page.locator('#q-error[data-first]')).toHaveCount(0);
      });
    }
  }
});
