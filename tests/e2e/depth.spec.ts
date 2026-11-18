// Step 17, design v3's depth (docs/step-17-design-v3.md; HANDOFF.md, "Design v3"; design/v8/
// theme.css): the page's atmosphere (tokens.css --canvas-bg, on .page), in light and dark, and not
// in print. tokens.test.ts holds the values to theme.css's; this checks the browser applies them.
// Against the sample build (npm run build:sample).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

const ROUTES = ['/', '/places', '/place/bangued-rural-health-unit-abra', '/learn', '/data', '/about', '/install', '/check', '/offline', '/no-such-page'];
const fil = (path: string) => (path === '/' ? '/fil' : `/fil${path}`);

/** A property's computed value for `declarations` on a probe element, in the page's current scheme. */
function probe(page: Page, declarations: string, property: string) {
  return page.evaluate(
    ([declarations, property]) => {
      const el = document.createElement('div');
      el.style.cssText = declarations;
      document.body.append(el);
      const value = getComputedStyle(el).getPropertyValue(property);
      el.remove();
      return value;
    },
    [declarations, property] as const,
  );
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme}`, () => {
    test.use({ colorScheme: scheme, expectedErrors: [/status of 404/] });

    test('every page has the atmosphere, Map ground at the top, on .page; the body keeps the flat canvas', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const path of [...ROUTES, ...ROUTES.map(fil)]) {
        await page.goto(path);
        const atmosphere = await probe(page, 'background-image: var(--canvas-bg)', 'background-image');
        expect(atmosphere).toMatch(/^radial-gradient\(.+\), linear-gradient\(.+\)$/);
        expect(atmosphere).toContain(scheme === 'light' ? 'rgb(220, 230, 229) 0px' : 'rgb(19, 39, 44) 0px');
        expect(await page.locator('.page').evaluate((el) => getComputedStyle(el).backgroundImage), path).toBe(atmosphere);
        expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), path).toBe(scheme === 'light' ? 'rgb(241, 243, 244)' : 'rgb(14, 20, 23)');
      }
    });
  });
}

test('print: no atmosphere, as before design v3 (Check prints its summary on white)', async ({ page }) => {
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
  for (const path of ['/about', '/learn', '/check']) {
    await page.goto(path);
    expect(await page.locator('.page').evaluate((el) => getComputedStyle(el).backgroundImage), path).toBe('none');
  }
});
