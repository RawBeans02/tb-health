// Selected states stay visible in forced colours (audit B11, B44). Chromium emulates the mode.
// Each selected state must compute to the system's Highlight colours, read from a probe, not
// merely differ from its neighbours (the author colours differ too, but at about 2.3:1).
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

test.skip(({ browserName }) => browserName !== 'chromium', 'forced-colors emulation is Chromium only');

const colours = (el: Locator) => el.evaluate((e) => { const cs = getComputedStyle(e); return { bg: cs.backgroundColor, fg: cs.color }; });

/** The system colours this browser uses in forced-colours mode. */
function systemColours(page: Page) {
  return page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.cssText = 'forced-color-adjust: none; background: Highlight; color: HighlightText';
    document.body.append(probe);
    const highlight = { bg: getComputedStyle(probe).backgroundColor, fg: getComputedStyle(probe).color };
    probe.style.cssText = 'forced-color-adjust: none; background: Canvas';
    const canvas = getComputedStyle(probe).backgroundColor;
    probe.style.cssText = 'forced-color-adjust: none; color: CanvasText';
    const canvasText = getComputedStyle(probe).color;
    probe.remove();
    return { highlight, canvas, canvasText };
  });
}

test('selected segment, current tab and current language are Highlight; the switch is Canvas off and Highlight on', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/places', { waitUntil: 'networkidle' });
  const system = await systemColours(page);

  expect(await colours(page.getByRole('group', { name: 'View' }).locator('button[aria-pressed="true"]'))).toEqual(system.highlight);
  expect(await colours(page.locator('.tab-bar a[aria-current]'))).toEqual(system.highlight);
  expect(await colours(page.locator('.site-header .lang-toggle a[aria-current]'))).toEqual(system.highlight);

  // The switch shows once a location is known; it starts on.
  await page.context().grantPermissions(['geolocation']);
  await page.getByRole('button', { name: 'Use my location' }).click();
  const sw = page.getByRole('switch');
  const track = sw.locator('.switch-track');
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  expect((await colours(track)).bg).toBe(system.highlight.bg);
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  expect((await colours(track)).bg).toBe(system.canvas);
});

test("a focused selected item's ring is drawn in CanvasText, not the author's ink (B77, B83)", async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
  const ring = (el: Locator) => el.evaluate((e) => ({ color: getComputedStyle(e).outlineColor, style: getComputedStyle(e).outlineStyle }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/places', { waitUntil: 'networkidle' });
  const system = await systemColours(page);
  await page.keyboard.press('Tab'); // keyboard focus, so :focus-visible draws the ring
  for (const selected of [page.getByRole('group', { name: 'View' }).locator('button[aria-pressed="true"]'), page.locator('.tab-bar a[aria-current]'), page.locator('.site-header .lang-toggle a[aria-current]')]) {
    await selected.focus();
    expect(await ring(selected)).toEqual({ color: system.canvasText, style: 'solid' });
  }
  // Learn's current contents link, in the wide layout.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/learn', { waitUntil: 'networkidle' });
  const current = page.locator('.toc-wide a[aria-current]');
  await expect(current).toHaveCount(1);
  await page.keyboard.press('Tab');
  await current.focus();
  expect(await ring(current)).toEqual({ color: system.canvasText, style: 'solid' });
});

test("Learn's figures keep their drawings in system colours: the marked parts CanvasText, the rest GrayText (step 16, all seven)", async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/learn', { waitUntil: 'networkidle' });
  const system = await systemColours(page);
  const grayText = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.cssText = 'forced-color-adjust: none; background: GrayText';
    document.body.append(probe);
    const bg = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return bg;
  });
  expect(grayText).not.toBe(system.canvasText);
  const bg = (selector: string) => page.locator(selector).first().evaluate((e) => getComputedStyle(e).backgroundColor);
  for (const [marked, rest] of [
    ['#l1 .fig-dots .is-sick', '#l1 .fig-dots span:last-child'],
    ['#l3 .fig-days .is-end', '#l3 .fig-days span:nth-child(2)'],
    ['#l4 .fig-bar > span', '#l4 .fig-bar'],
    ['#l6 .fig-run.is-course', '#l6 .fig-run.is-kids'],
    ['#l7 .fig-run.is-now', '#l7 .fig-run.is-before'],
    ['#l9 .fig-grid .is-on', '#l9 .fig-grid span:last-child'],
  ]) {
    expect(await bg(marked), marked).toBe(system.canvasText);
    expect(await bg(rest), rest).toBe(grayText);
  }
  // L1's and L2's drawings are SVG: their fills and strokes, the same way.
  const paint = (selector: string, property: 'fill' | 'stroke') => page.locator(selector).first().evaluate((e, p) => getComputedStyle(e).getPropertyValue(p), property);
  expect(await paint('#l2 .room-sick', 'fill'), 'L2: the person who coughs').toBe(system.canvasText);
  expect(await paint('#l2 .room-other', 'fill'), 'L2: the other person').toBe(grayText);
  expect(await paint('#l2 .room-drops', 'fill'), 'L2: the droplets').toBe(system.canvasText);
  expect(await paint('#l2 .not-icon', 'stroke'), 'L2: a "Not through" icon').toBe(system.canvasText);
  expect(await paint('#l1 .fig-person.is-on', 'fill'), 'L1: the person who carries the germs').toBe(system.canvasText);
});

test('the glass is solid in forced colours: the system Canvas, opaque, with no blur (design v3, step 17)', async ({ page }) => {
  // The browser forces the glass's colour to the system's but keeps its alpha, and keeps the blur:
  // .glass, .glass-bar and .glass-float take Canvas and no blur instead (chrome.css).
  await page.emulateMedia({ forcedColors: 'active' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'networkidle' });
  const system = await systemColours(page);
  for (const selector of ['.site-header-glass', '.tab-bar', '.planner-sheet']) {
    const look = await page.locator(selector).evaluate((el) => {
      const style = getComputedStyle(el);
      return { bg: style.backgroundColor, blur: style.backdropFilter };
    });
    expect(look, selector).toEqual({ bg: system.canvas, blur: 'none' });
  }
});
