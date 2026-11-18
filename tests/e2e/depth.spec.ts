// Step 17, design v3's depth (docs/step-17-design-v3.md; HANDOFF.md, "Design v3"; design/v8/
// theme.css): the page's atmosphere (tokens.css --canvas-bg, on .page) and every white group's card
// shadow (--card-shadow), in light and dark, and neither in print. tokens.test.ts holds the values
// to theme.css's and depth.test.ts which rules carry them; this checks the browser applies them.
// Against the sample build (npm run build:sample).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

const ROUTES = ['/', '/places', '/place/bangued-rural-health-unit-abra', '/learn', '/data', '/about', '/install', '/check', '/offline', '/no-such-page'];
const fil = (path: string) => (path === '/' ? '/fil' : `/fil${path}`);
// The white groups: README's grouped list and every other white box with the group radius.
const WHITE = '.group, .about-card, .panel, .install-done, .toc-wide, .fig, .filters-panel, .empty-panel, .map-frame';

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

/** Every white group on the page that shows, with its box shadow. */
function whiteGroups(page: Page) {
  return page.evaluate((selector) => [...document.querySelectorAll<HTMLElement>(selector)].filter((el) => el.getClientRects().length).map((el) => ({ what: `${el.localName}.${[...el.classList].join('.')}`, shadow: getComputedStyle(el).boxShadow })), WHITE);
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

    test('every white group carries the card shadow, on every page that has one', async ({ page }) => {
      const seen = new Set<string>();
      for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
        await page.setViewportSize(size);
        for (const path of ROUTES) {
          await page.goto(path);
          if (path === '/places') await expect(page.locator('.places-results .facility').first()).toBeVisible();
          if (path === '/check') await page.getByRole('button', { name: 'Start' }).click();
          const shadow = await probe(page, 'box-shadow: var(--card-shadow)', 'box-shadow');
          expect(shadow).not.toBe('none');
          for (const group of await whiteGroups(page)) {
            seen.add(group.what.split('.').slice(0, 2).join('.'));
            expect(group.shadow, `${path} at ${size.width}px: ${group.what}`).toBe(shadow);
          }
        }
      }
      // Grouped lists, About's cards, Data's panels, Learn's figures and contents, Places' filters.
      expect([...seen].sort()).toEqual(expect.arrayContaining(['aside.filters-panel', 'details.toc-narrow', 'div.about-card', 'figure.fig', 'nav.toc-wide', 'section.panel', 'ul.group']));
    });
  });
}

test('print: no atmosphere and no card shadow, as before design v3 (Check prints its summary on white)', async ({ page }) => {
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
  for (const path of ['/about', '/learn', '/check']) {
    await page.goto(path);
    expect(await page.locator('.page').evaluate((el) => getComputedStyle(el).backgroundImage), path).toBe('none');
    const groups = await whiteGroups(page);
    expect(groups.length, path).toBeGreaterThan(0);
    expect(groups.filter((group) => group.shadow !== 'none'), path).toEqual([]);
  }
});
