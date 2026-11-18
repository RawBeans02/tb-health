// The sticky header and the floating tab bar never hide what they shouldn't (audit B10, B14):
// link targets land below the header, Check's Next keeps 14px above the tab bar however many
// lines the tab labels take (lead's ruling on B14), the footer clears it, and focus stays
// visible when zoomed.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { scrollSettled } from './helpers.ts';

/** The band between the header's bottom and the tab bar's top (or the window's bottom). */
function band(page: Page) {
  return page.evaluate(() => {
    const header = document.querySelector('.site-header')!.getBoundingClientRect();
    const bar = document.querySelector('.tab-bar')!.getBoundingClientRect();
    return { top: header.bottom, bottom: bar.height > 0 ? bar.top : innerHeight };
  });
}

async function belowHeader(page: Page, selector: string) {
  // In-page jumps scroll smoothly since step 16 (V30), and Data's aims again once its charts are
  // laid out: wait until the target is in place, then check it is still there once the page is still.
  const { top } = await band(page);
  const y = async () => (await page.locator(selector).boundingBox())!.y;
  await expect.poll(async () => { const at = await y(); return at >= top - 1 && at < top + 120; }).toBe(true);
  await scrollSettled(page);
  expect(await y()).toBeGreaterThanOrEqual(top - 1);
  expect(await y()).toBeLessThan(top + 120);
}

test.describe('tab bar clearance (B14)', () => {
  for (const lang of ['en', 'fil'] as const) {
    for (const width of [360, 375, 390]) {
      test(`${lang} at ${width}px: Next sits 14px above the tab bar; the footer clears it`, async ({ page }) => {
        // The danger-signs step: long enough that Next sticks above the tab bar.
        await page.setViewportSize({ width, height: 640 });
        await page.goto(lang === 'fil' ? '/fil/check' : '/check');
        await page.getByRole('button', { name: lang === 'fil' ? 'Simulan' : 'Start' }).click();
        await expect(page.locator('main h1')).toBeFocused();
        await page.locator('.check-choice').first().click();
        await page.locator('.next-bar button').click();
        await expect(page.locator('.check-choice')).toHaveCount(5);
        await expect(page.locator('main h1')).toBeFocused();
        const next = (await page.locator('.next-bar button').boundingBox())!;
        const bar = (await page.locator('.tab-bar').boundingBox())!;
        expect(Math.abs(bar.y - (next.y + next.height) - 14)).toBeLessThanOrEqual(1);

        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await scrollSettled(page); // smooth since step 16 (V30)
        const last = (await page.locator('.site-footer-credit').boundingBox())!;
        expect(last.y + last.height).toBeLessThanOrEqual((await page.locator('.tab-bar').boundingBox())!.y);
      });
    }
  }
});

test.describe('the tab bar is measured before first paint (B68)', () => {
  // A bar taller than its 70px fallback must be measured in the first frame, or the footer moves
  // after it: before design v3, Filipino's long labels wrapped at tablet widths (an 81px bar), and
  // with only the fallback until tabbar.ts ran, the footer moved 11px after the first paint. Design
  // v3's short labels keep every live bar on one line (step 17). My care's fifth tab, "Aking
  // gamutan", takes two lines in Filipino under 352px (HANDOFF.md, 18 Nov 2026), so the test adds it
  // to the page's HTML, before the pre-paint script that measures the bar, as a build with My care
  // would ship it (V28: none does yet).
  type Frame = { tab: string; bar: number; footer: number };
  const recorded = () => (window as unknown as { frames_: Frame[] }).frames_;
  const CARE = '<li><a href="#my-care"><svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0"></path></svg><span>Aking gamutan</span></a></li>';
  for (const [width, height] of [[320, 640], [351, 740]]) {
    test(`/fil/offline at ${width}x${height}, with five tabs: --tabbar-h is the bar's height in the first frame, and the footer stays put`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.route('**/fil/offline', async (route) => {
        const response = await route.fetch();
        const html = await response.text();
        const five = html.replace(/(<nav class="tab-bar[^>]*><ul>[\s\S]*?)(<\/ul><\/nav>)/, (_, list: string, end: string) => `${list}${CARE}${end}`);
        expect(five).not.toBe(html);
        await route.fulfill({ response, body: five });
      });
      await page.addInitScript(() => {
        const frames: Frame[] = [];
        (window as unknown as { frames_: Frame[] }).frames_ = frames;
        const tick = () => {
          const bar = document.querySelector('.tab-bar');
          const footer = document.querySelector('.site-footer');
          if (bar && footer) {
            frames.push({ tab: getComputedStyle(document.documentElement).getPropertyValue('--tabbar-h').trim(), bar: Math.round(bar.getBoundingClientRect().height), footer: Math.round(footer.getBoundingClientRect().top) });
          }
          if (frames.length < 30) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.goto('/fil/offline');
      await page.waitForFunction(() => (window as unknown as { frames_: Frame[] }).frames_.length >= 30);
      const all = await page.evaluate(recorded);
      expect(all[0].bar).toBeGreaterThan(70);
      expect(all[0].tab).toBe(`${all[0].bar}px`);
      expect(new Set(all.map((f) => f.footer)).size).toBe(1);
    });
  }
});

test.describe('link targets below the header (B10)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test("Learn's contents", async ({ page }) => {
    await page.goto('/learn');
    await page.locator('.toc-narrow summary').click();
    const link = page.locator('.toc-narrow a').nth(3);
    const id = (await link.getAttribute('href'))!.split('#')[1];
    await link.click();
    await belowHeader(page, `#${id}`);
  });

  test("Data's index", async ({ page }) => {
    await page.goto('/data');
    const link = page.locator('.data-index a').nth(2);
    const id = (await link.getAttribute('href'))!.split('#')[1];
    await link.click();
    await belowHeader(page, `#${id}`);
  });

  test('#numbers and #accessibility', async ({ page }) => {
    await page.goto('/data#numbers');
    await belowHeader(page, '#numbers');
    await page.goto('/about#accessibility');
    await belowHeader(page, '#accessibility');
  });
});

test.describe('focus stays visible when zoomed (B10, WCAG 2.4.11)', () => {
  // 200% and 400% of a 1280 x 900 window.
  for (const [zoom, width, height] of [[200, 640, 450], [400, 320, 225]] as const) {
    test(`Shift+Tab through Places at ${zoom}%`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/places', { waitUntil: 'networkidle' });
      await page.locator('.site-footer a').last().focus();
      // That focus scrolls smoothly to the footer (V30): let it end before the first Shift+Tab.
      // WebKit moves focus during an in-flight smooth scroll without scrolling to it, so the
      // field 6,800px up stayed off screen in about half of the step 17 baseline's runs.
      await scrollSettled(page);
      const hidden: string[] = [];
      const check = async () => {
        const { top, bottom } = await band(page);
        return page.evaluate(({ top, bottom }) => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body || el.closest('.site-header, .tab-bar')) return null;
          const r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) return null;
          return Math.min(r.bottom, bottom) - Math.max(r.top, top) > 0 ? null : `${el.localName} "${(el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(r.top)}..${Math.round(r.bottom)}`;
        }, { top, bottom });
      };
      for (let i = 0; i < 60; i++) {
        await page.keyboard.press('Shift+Tab');
        // Focus scrolls smoothly since step 16 (V30), and WebKit sometimes scrolls a far-off
        // field into view a moment after it takes focus.
        await scrollSettled(page);
        let seen = await check();
        for (let wait = 0; seen && wait < 10; wait++) {
          await page.waitForTimeout(100);
          seen = await check();
        }
        if (seen) hidden.push(seen);
      }
      expect(hidden).toEqual([]);
    });
  }

  // A reader who presses Tab, or Shift+Tab, ten times without pausing moves focus while the last
  // focus is still scrolling smoothly into view (V30). In WebKit a focus change during an in-flight
  // smooth scroll can be left off screen (step 17's baseline; the lead's real-reader check). Once
  // the page is still, the focused element must be on screen. WebKit's Tab reaches only text
  // fields unless Option is held, so it presses Option+Tab there, as Safari's keyboard users do
  // to reach links and buttons (and as the skip link test does).
  for (const back of [false, true]) {
    test(`${back ? 'Shift+Tab' : 'Tab'} ten times without a pause, through Places at 200%`, async ({ page, browserName }) => {
      await page.setViewportSize({ width: 640, height: 450 });
      await page.goto('/places', { waitUntil: 'networkidle' });
      if (back) {
        await page.locator('.site-footer a').last().focus();
        await scrollSettled(page);
      }
      const key = `${browserName === 'webkit' ? 'Alt+' : ''}${back ? 'Shift+' : ''}Tab`;
      for (let i = 0; i < 10; i++) await page.keyboard.press(key);
      await scrollSettled(page);
      const { top, bottom } = await band(page);
      const where = await page.evaluate(({ top, bottom }) => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return 'nothing focused';
        if (el.closest('.site-header, .tab-bar')) return null;
        const r = el.getBoundingClientRect();
        return Math.min(r.bottom, bottom) - Math.max(r.top, top) > 0 ? null : `${el.localName} "${(el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(r.top)}..${Math.round(r.bottom)}`;
      }, { top, bottom });
      expect(where).toBeNull();
    });
  }
});
