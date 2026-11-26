// The account page's Next never sits on a field (preview finding P1, a design call made under the
// owner's special authority, 26 Nov 2026; care.css .c-pin). On a phone's Safari with its bars
// (iPhone 13's 390x664 window) Next stays in the flow, after the last field. On a taller phone
// (Pixel 7's 412x839) it's pinned above the tab bar on a backing, and still clear of every field,
// both when each step opens and when a field takes focus. Every sign-up step and the log-in form,
// in English and Filipino. Made-up data only (api.ts).
import { devices, type Page } from '@playwright/test';
import { account } from '../../../src/content/account.ts';
import { expect, test } from './fixtures.ts';
import { PIN, stubApi } from './api.ts';

// Signed out, the page asks who's signed in, and the browser logs the 401 as a failed load.
test.use({ expectedErrors: [/^Failed to load resource: the server responded with a status of 401/] });

const { defaultBrowserType: _iphoneBrowser, ...iphone } = devices['iPhone 13'];
const { defaultBrowserType: _pixelBrowser, ...pixel } = devices['Pixel 7'];
const SIZES = [
  { name: '390x664, a phone with its browser bars', device: iphone },
  { name: '412x839, a taller phone', device: pixel },
];

type Lang = 'en' | 'fil';

/**
 * Each field on screen that Next's box overlaps (its backing included), with by how much. A field
 * out of the window isn't covered. A text field counts by its border box, since its edge is what
 * shows. A choice row (role radio or checkbox) counts by what it shows: its words and tick, inside
 * its padding. Its padding is see-through, on the page's own color.
 */
async function underNext(page: Page, onlyFocused = false): Promise<string[]> {
  return page.evaluate((focusedOnly) => {
    const pin = document.querySelector('.c-pin');
    if (!pin) return ['no .c-pin on the page'];
    const next = pin.getBoundingClientRect();
    const fields = [...document.querySelectorAll<HTMLElement>('form input, form select, form textarea, form [role="radio"], form [role="checkbox"]')];
    const found: string[] = [];
    for (const field of focusedOnly ? fields.filter((f) => f === document.activeElement) : fields) {
      if (pin.contains(field)) continue;
      const border = field.getBoundingClientRect();
      if (border.width === 0 || border.height === 0 || border.bottom <= 0 || border.top >= window.innerHeight) continue;
      const row = field.matches('[role="radio"], [role="checkbox"]');
      const style = getComputedStyle(field);
      const box = { top: border.top + (row ? parseFloat(style.paddingTop) : 0), bottom: border.bottom - (row ? parseFloat(style.paddingBottom) : 0), left: border.left, right: border.right };
      const tall = Math.min(box.bottom, next.bottom) - Math.max(box.top, next.top);
      const wide = Math.min(box.right, next.right) - Math.max(box.left, next.left);
      if (tall > 0 && wide > 0) found.push(`${field.id || field.getAttribute('role') || field.tagName.toLowerCase()} by ${Math.round(tall)}px`);
    }
    return found;
  }, onlyFocused);
}

/** Next is clear of every field when the step opens, and of each field once it has focus. */
async function clearOfFields(page: Page, where: string) {
  expect(await underNext(page), `${where}: Next sits on a field when the step opens`).toEqual([]);
  for (const field of await page.locator('form input:visible, form textarea:visible, form select:visible').all()) {
    await field.focus();
    expect(await underNext(page, true), `${where}: Next sits on the focused field`).toEqual([]);
  }
}

async function next(page: Page, lang: Lang, heading: string) {
  await page.getByRole('button', { name: account.next[lang] }).click();
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeFocused();
}

for (const size of SIZES) {
  for (const lang of ['en', 'fil'] as const) {
    test.describe(`${size.name}, ${lang}`, () => {
      test.use(size.device);
      const home = lang === 'en' ? '/care/account' : '/fil/care/account';

      test('each sign-up step: Next is clear of every field', async ({ page }) => {
        await stubApi(page.context(), null);
        await page.goto(home);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.h1_1[lang]);
        await clearOfFields(page, 'step 1');
        await page.getByLabel(account.name[lang]).fill('Sample New Patient');
        await next(page, lang, account.h1_2[lang]);
        await clearOfFields(page, 'step 2');
        await page.getByLabel(account.phone[lang]).fill('0900 000 0002');
        await next(page, lang, account.h1_3[lang]);
        await clearOfFields(page, 'step 3');
        await page.getByLabel(account.otp[lang]).fill('246810');
        await next(page, lang, account.h1_4[lang]);
        await clearOfFields(page, 'step 4');
        await page.getByLabel(account.pin[lang]).fill(PIN);
        await next(page, lang, account.h1_5[lang]);
        await clearOfFields(page, 'step 5');
      });

      test('the log-in form: Next is clear of every field', async ({ page }) => {
        await stubApi(page.context(), null);
        await page.goto(`${home}#login`);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.h1Login[lang]);
        await clearOfFields(page, 'log in');
      });
    });
  }
}
