// Step 17, Home's hero (docs/step-17-design-v3.md, call 6; HANDOFF.md, "Design v3", Home;
// Home.dc.html): the headline and lede sit on the backdrop, clear of the route and its stops below
// 768px and of the lungs from 768px; with a default text size too large for the screen, the route
// and its stops go (before production, 20 Nov 2026); nothing smaller sits there; the lungs are
// decorative, can't hold up the first paint and show nothing if their image doesn't load; the red
// dot left the backdrop (V26); the two badges show from 1200px, from the data in the page, with
// nothing fetched for them; their text is legible on its glass, measured over the lungs. Against
// the sample build (npm run build:sample).
import type { Page } from '@playwright/test';
import { decodePng } from '../../scripts/compare-screens.mjs';
import { expect, test } from './fixtures.ts';

// Playwright's WebKit screenshots add a style of their own, which the CSP blocks and reports; only
// the tests that read pixels expect that one message.
const SHOT_STYLE = /^CSP violation: style-src-elem blocked inline$/;

// The lungs show from 768px only (V32): the overlap is measured where they show.
const WIDTHS = [768, 1000, 1280, 1440];
const PHONES = [320, 390];
// The route runs down --hero-x (92% on phones, 80% from 620px) in a casing 42px wide. Below 768px
// the headline and lede keep the prototype's reservations clear of it (theme.css:708 and :714): V32
// took the lungs off phones, not that layout.
const ROUTE_WIDTHS = [320, 360, 390, 414, 600, 620, 767];
const CASING = 21; // half the casing's stroke (home.css, .map-casing)
// With a larger default text size, or a viewport narrower than 320px, the route and its stops go
// at 10em + 64px or narrower, an em being the default text size (home.css). The cells are the
// riskiest of the lead's sweep (20 Nov 2026; docs/AUDIT-build.md, step 17), on each side of the
// rule's edge: the default 16px at 190 to 240px wide (browser zoom that narrows the page reaches
// it), then larger sizes.
const hiddenUpTo = (px: number) => 10 * px + 64;
const PHONE_TO_TABLET = [320, 360, 375, 390, 414, 600, 767];
const LARGER_TEXT: [number, number[]][] = [
  [16, [190, 200, 224, 230, 240]],
  ...[20, 24, 26, 28, 29, 30, 31, 32].map((px): [number, number[]] => [px, PHONE_TO_TABLET]),
];
// The lungs' shape inside their square box: the first mask of icons/lungs-v3.webp (540 × 540 of
// the 1620 × 540 sprite) is opaque (alpha over 8) from x 46 to 494 and y 5 to 487.
const SHAPE = { left: 46 / 540, right: 494 / 540, top: 5 / 540, bottom: 487 / 540 };

type Box = { left: number; top: number; right: number; bottom: number };

/** The lungs' visible shape and every line box of the headline and the lede, in page coordinates. */
function geometry(page: Page) {
  return page.evaluate((shape) => {
    const lungs = document.querySelector('.hero-lungs')!.getBoundingClientRect();
    const lines = (selector: string) => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector(selector)!);
      return [...range.getClientRects()].map((r) => ({ left: r.left, top: r.top + scrollY, right: r.right, bottom: r.bottom + scrollY }));
    };
    return {
      box: { width: lungs.width, height: lungs.height },
      shape: {
        left: lungs.left + lungs.width * shape.left,
        right: lungs.left + lungs.width * shape.right,
        top: lungs.top + scrollY + lungs.height * shape.top,
        bottom: lungs.top + scrollY + lungs.height * shape.bottom,
      },
      text: [...lines('.hero-text h1'), ...lines('.hero-lede')],
    };
  }, SHAPE);
}
const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

type Point = { x: number; y: number };
// The stops' ring: .map-dot's box-shadow (home.css), drawn around the disc.
const RING = 8;

/**
 * Whether the route shows, its centre line in the viewport when it does (the casing's vertices
 * through its screen matrix, so the phones' shift is in), --hero-x resolved on the map, the three
 * stops (whether each shows, its centre, and its radius with the ring), the root's font size, and
 * every line box of the headline and the lede.
 */
function routeAndText(page: Page) {
  return page.evaluate((ring) => {
    const shown = (el: Element) => getComputedStyle(el).display !== 'none';
    const routeShown = shown(document.querySelector('.hero-route')!);
    const points: { x: number; y: number }[] = [];
    if (routeShown) {
      const casing = document.querySelector<SVGPathElement>('.map-casing')!;
      const matrix = casing.getScreenCTM()!;
      const numbers = casing.getAttribute('d')!.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
      for (let i = 0; i < numbers.length; i += 2) {
        const p = new DOMPoint(numbers[i], numbers[i + 1]).matrixTransform(matrix);
        points.push({ x: p.x, y: p.y });
      }
    }
    const stops = [...document.querySelectorAll<HTMLElement>('.map-dot')].map((dot) => {
      const r = dot.getBoundingClientRect();
      return { shown: shown(dot), x: r.left + r.width / 2, y: r.top + r.height / 2, radius: r.width / 2 + ring };
    });
    const map = document.querySelector<HTMLElement>('.planner-map')!;
    const box = map.getBoundingClientRect();
    const heroX = box.left + (parseFloat(getComputedStyle(map).getPropertyValue('--hero-x')) / 100) * box.width;
    const lines = (selector: string) => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector(selector)!);
      return [...range.getClientRects()].map((r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }));
    };
    const root = getComputedStyle(document.documentElement).fontSize;
    return { routeShown, points, stops, heroX, root, text: [...lines('.hero-text h1'), ...lines('.hero-lede')] };
  }, RING);
}

/** The shortest distance from a point to a box. */
const distance = (p: Point, box: Box) => Math.hypot(Math.max(box.left - p.x, 0, p.x - box.right), Math.max(box.top - p.y, 0, p.y - box.bottom));

/** The shortest distance from the route's centre line to a box, sampled every pixel along the line. */
function clearance(points: Point[], box: Box) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let s = 0; s <= steps; s++) best = Math.min(best, distance({ x: a.x + ((b.x - a.x) * s) / steps, y: a.y + ((b.y - a.y) * s) / steps }, box));
  }
  return best;
}

/** The lines that cross the route's casing or sit on a stop's disc or ring, of the route and stops that show. */
function onRoute({ routeShown, points, stops, text }: Awaited<ReturnType<typeof routeAndText>>) {
  return text
    .map((line) => ({ ...line, clearance: routeShown ? clearance(points, line) : Infinity, onStop: stops.some((stop) => stop.shown && distance(stop, line) < stop.radius) }))
    .filter((line) => line.clearance < CASING || line.onStop);
}

test.describe('the headline and the lede (Home.dc.html:56–65)', () => {
  for (const lang of ['en', 'fil'] as const) {
    for (const width of WIDTHS) {
      test(`${lang} at ${width}px: they never overlap the lungs' shape`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(lang === 'fil' ? '/fil' : '/');
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        const { box, shape, text } = await geometry(page);
        // From 768px the lungs show (V32), square: 300px wide, then up to 520px from 1000px.
        expect(box.width).toBeGreaterThan(100);
        expect(box.height).toBe(box.width);
        expect(text.length).toBeGreaterThanOrEqual(2);
        expect(text.filter((line) => overlaps(line, shape))).toEqual([]);
      });
    }
  }

  for (const lang of ['en', 'fil'] as const) {
    for (const width of ROUTE_WIDTHS) {
      test(`${lang} at ${width}px: no line of the headline or the lede crosses the route's casing or a stop`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(lang === 'fil' ? '/fil' : '/');
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        const measured = await routeAndText(page);
        const { routeShown, points, stops, heroX, text } = measured;
        // At the default text size the route and its three stops show (larger sizes: below).
        expect(routeShown).toBe(true);
        expect(stops.map((stop) => stop.shown)).toEqual([true, true, true]);
        // The route's first leg runs down --hero-x, which the reservations are measured from.
        expect(Math.abs(points[0].x - heroX)).toBeLessThan(1);
        expect(Math.abs(points[1].x - heroX)).toBeLessThan(1);
        expect(text.length).toBeGreaterThanOrEqual(2);
        expect(onRoute(measured)).toEqual([]);
      });
    }

    // Before production (the lead's call, 20 Nov 2026): with text this large for the screen the
    // headline and lede grow down the hero onto the route's diagonal, where the red headline can't
    // be read on the teal route (1.06:1 in light, 1.77:1 in dark). At 10em + 64px or narrower the
    // route and its stops go (home.css). At every cell here no line crosses what shows. The
    // clearance is checked before the rule, so a build without the rule fails on the clearance.
    // A larger default text size is set through the DevTools protocol, so those rows run in
    // Chromium only (textsize.spec.ts); the 16px row needs none and runs in WebKit too.
    for (const [px, widths] of LARGER_TEXT) {
      test(`${lang} with a ${px}px default text size, ${widths[0]} to ${widths.at(-1)}px: no line crosses the route or a stop that shows, and at ${hiddenUpTo(px)}px or narrower they don't show`, async ({ page, browserName }) => {
        test.skip(px !== 16 && browserName !== 'chromium', 'sets the default text size through CDP');
        if (px !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: px } });
        for (const width of widths) {
          await page.setViewportSize({ width, height: 844 });
          await page.goto(lang === 'fil' ? '/fil' : '/');
          await page.evaluate(() => document.fonts.ready.then(() => undefined));
          const measured = await routeAndText(page);
          const at = `at ${width}px`;
          expect(measured.root, at).toBe(`${px}px`);
          expect(onRoute(measured), at).toEqual([]);
          const shown = width > hiddenUpTo(px);
          expect([measured.routeShown, ...measured.stops.map((stop) => stop.shown)], at).toEqual([shown, shown, shown, shown]);
        }
      });
    }

    for (const width of PHONES) {
      test(`${lang} at ${width}px, no lungs (V32): they don't show and no request goes out for their image`, async ({ page }) => {
        const asked: string[] = [];
        page.on('request', (request) => {
          if (request.url().includes('lungs-v3.webp')) asked.push(request.url());
        });
        await page.setViewportSize({ width, height: 900 });
        await page.goto(lang === 'fil' ? '/fil' : '/', { waitUntil: 'networkidle' });
        await expect(page.locator('.hero-lungs')).toBeHidden();
        expect(asked).toEqual([]);
      });
    }
  }

  test('from 768px the lungs show and their image is requested (1280px)', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('lungs-v3.webp')) asked.push(request.url());
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.locator('.hero-lungs')).toBeVisible();
    expect(asked).toHaveLength(1);
  });

  test('the headline is display size: Atkinson 500 in --title (V38), 40px at 320px and 88px at 1440px; the lede Ink', async ({ page }) => {
    for (const [width, size] of [[320, '40px'], [1440, '88px']] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      const h1 = page.locator('.hero-text h1');
      await expect(h1).toHaveText('Find your way to TB care.');
      await expect(h1).toHaveCSS('font-size', size);
      await expect(h1).toHaveCSS('font-weight', '500');
      await expect(h1).toHaveCSS('color', 'rgb(29, 29, 31)'); // --title (V38)
      expect(await h1.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/^"?Atkinson Hyperlegible Next-[0-9a-f]+"?,/);
      await expect(page.locator('.hero-lede')).toHaveCSS('color', 'rgb(29, 29, 31)');
    }
  });

  test('nothing else sits on the backdrop: only the headline and the lede; the form and the badges are on glass', async ({ page }) => {
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      const onBackdrop = await page.evaluate(() =>
        [...document.querySelectorAll('#planner *')]
          .filter((el) => !el.closest('.glass, [aria-hidden="true"]'))
          .filter((el) => [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim()))
          .map((el) => el.localName + [...el.classList].map((c) => `.${c}`).join('')),
      );
      expect(onBackdrop, `at ${width}px`).toEqual(['h1.display', 'p.hero-lede']);
    }
  });
});

test.describe("the backdrop (Home.dc.html:42–53)", () => {
  test('is hidden from assistive technology, with the route, three stops and the lungs (four layers, shown from 768px), and no "you are here" dot (V26), which stays on "Use my location" and the route\'s start', async ({ page }) => {
    await page.goto('/');
    const map = page.locator('.planner-map');
    await expect(map).toHaveAttribute('aria-hidden', 'true');
    await expect(map.locator('.map-route')).toHaveCount(1);
    await expect(map.locator('.map-dot')).toHaveCount(3);
    await expect(map.locator('.hero-lungs > i')).toHaveCount(4);
    await expect(page.locator('#planner img')).toHaveCount(0);
    // Neither TB red nor, since V38, the "you are here" colour (--here).
    const red = await page.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      const colours = ['var(--tb-red)', 'var(--here)'].map((value) => {
        probe.style.color = value;
        return getComputedStyle(probe).color;
      });
      probe.remove();
      return [...document.querySelectorAll('.planner-map, .planner-map *')]
        .filter((el) => {
          const s = getComputedStyle(el);
          return colours.some((c) => [s.backgroundColor, s.borderTopColor, s.fill, s.stroke].includes(c) || s.boxShadow.includes(c));
        })
        .map((el) => el.className.toString());
    });
    expect(red).toEqual([]);
    // V26: the "you are here" dot is on "Use my location", and starts the route; in --here, calm's
    // blue, since V38 (it was TB red).
    await expect(page.locator('#planner .locate .locate-dot')).toBeVisible();
    await expect(page.locator('#planner .locate .locate-dot')).toHaveCSS('background-color', 'rgb(10, 108, 214)');
    await page.locator('#from').fill('Quezon City');
    await page.locator('#planner button[type="submit"]').click();
    await expect(page.locator('.route-step--origin .you-dot')).toHaveCSS('background-color', 'rgb(10, 108, 214)');
  });

  // On phones the headline is the largest paint (V32 took the lungs off them). From 768px the lungs
  // can be, in English; Lighthouse desktop checks they don't hold it up (the report).
  test('on phones the headline is the largest paint (V32)', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'the largest-contentful-paint entries are read in Chromium');
    for (const path of ['/', '/fil']) {
      for (const width of PHONES) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path, { waitUntil: 'load' });
        await page.waitForTimeout(300);
        // Every entry so far, buffered: the last is the largest paint.
        const last = await page.evaluate(
          () =>
            new Promise<string>((resolve) => {
              new PerformanceObserver((list) => {
                const entry = list.getEntries().at(-1) as PerformanceEntry & { element?: Element | null };
                const el = entry?.element;
                resolve(!el ? 'none' : el.closest('.lungs') ? 'the lungs' : `${el.localName}.${[...el.classList].join('.')}`);
              }).observe({ type: 'largest-contentful-paint', buffered: true });
            }),
        );
        expect(last, `${path} at ${width}px`).toBe('h1.display');
      }
    }
  });

  /** The lungs' shape as it renders, and as it renders with the lungs hidden: the shape's box only,
      so no text nearby can differ by its antialiasing when a layer changes. */
  async function lungsShots(page: Page, width: number) {
    const box = (await page.locator('.hero-lungs').boundingBox())!;
    const left = box.x + box.width * SHAPE.left;
    const right = Math.min(width, box.x + box.width * SHAPE.right);
    const clip = { x: left, y: box.y + box.height * SHAPE.top, width: right - left, height: box.height * (SHAPE.bottom - SHAPE.top) };
    // The caret is left as it is: hiding it injects a style the CSP blocks in WebKit.
    const shot = async () => decodePng(await page.screenshot({ clip, caret: 'initial' })).data;
    const shown = await shot();
    await page.evaluate(() => document.querySelector<HTMLElement>('.hero-lungs')!.style.setProperty('visibility', 'hidden'));
    const hidden = await shot();
    await page.evaluate(() => document.querySelector<HTMLElement>('.hero-lungs')!.style.removeProperty('visibility'));
    return { shown, hidden };
  }
  // Nothing shows: no pixel of the lungs' shape differs from the lungs hidden by more than 24 levels
  // in any channel (compositing can move a few levels where a filter layer sits; the lungs, once in,
  // differ by far more).
  const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= 24);

  for (const width of [768, 1280]) {
    test(`at ${width}px, nothing shows in the lungs' place while their image loads, and they show once it's in`, async ({ page, browserName }) => {
      test.skip(browserName === 'webkit', "WebKit's screenshot waits for the held image, so the loading state can't be read there");
      await page.setViewportSize({ width, height: 900 });
      let release!: () => void;
      const held = new Promise<void>((resolve) => (release = resolve));
      await page.route('**/icons/lungs-v3.webp', async (route) => {
        await held;
        await route.continue();
      });
      // No wait for the fonts: in WebKit, document.fonts.ready waits for the page's load, which the
      // held image holds back. The shape's box has no text in it.
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.hero-lungs')).toBeVisible();
      const loading = await lungsShots(page, width);
      expect(same(loading.shown, loading.hidden), 'while loading').toBe(true);
      release();
      await expect.poll(async () => { const now = await lungsShots(page, width); return same(now.shown, now.hidden); }, { timeout: 5000 }).toBe(false);
    });
  }

  test.describe('if their image fails', () => {
    // One pattern: a two-item array here would read as Playwright's [value, options] form.
    test.use({ expectedErrors: [/^Failed to load resource|^CSP violation: style-src-elem blocked inline$/] });
    for (const width of [768, 1280]) {
      test(`at ${width}px, nothing shows in the lungs' place`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.route('**/icons/lungs-v3.webp', (route) => route.abort());
        await page.goto('/');
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        const failed = await lungsShots(page, width);
        expect(same(failed.shown, failed.hidden)).toBe(true);
      });
    }
  });
});

test.describe("the badges (Home.dc.html:122–125)", () => {
  test('show from 1200px only, with the data in the page: 2,929 testing sites (2024) and 84% cured or finished (2023), in both languages; nothing is fetched for them', async ({ page }) => {
    const data: string[] = [];
    page.on('request', (request) => {
      if (/tb-ph-data\.json/.test(request.url())) data.push(request.url());
    });
    for (const width of [390, 1199]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      await expect(page.locator('.hero-badges')).toBeHidden();
    }
    await page.setViewportSize({ width: 1200, height: 900 });
    for (const [path, sites, success] of [
      ['/', 'TB testing sites (2024)', 'cured or finished treatment (2023)'],
      ['/fil', 'TB testing site (2024)', 'gumaling o nakatapos ng gamutan (2023)'],
    ] as const) {
      await page.goto(path);
      const badges = page.locator('.hero-badge');
      await expect(badges).toHaveCount(2);
      await expect(badges.nth(0)).toBeVisible();
      await expect(badges.nth(0).locator('b')).toHaveText('2,929');
      await expect(badges.nth(0).locator('span')).toHaveText(sites);
      await expect(badges.nth(1).locator('b')).toHaveText('84%');
      await expect(badges.nth(1).locator('span')).toHaveText(success);
      await expect(badges.nth(0)).toHaveClass(/\bglass\b/);
    }
    expect(data).toEqual([]);
  });

  test.describe('legible on their glass', () => {
  test.use({ expectedErrors: [SHOT_STYLE] });
  // The labels are 15px Secondary on glass over the lungs: token maths can't see the lungs' white
  // highlights through the blur, so the glass is read from the page. The labels need 4.5:1; the
  // numbers, 28px, 3:1 as large text.
  for (const scheme of ['light', 'dark'] as const) {
    for (const width of [1200, 1280, 1440]) {
      test(`${scheme} at ${width}px: the badges' labels reach 4.5:1 and their numbers 3:1 on the glass as it renders, over the lungs`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/');
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        await expect(page.locator('.hero-lungs')).toBeVisible();
        const parts = await page.evaluate(() =>
          [...document.querySelectorAll('.hero-badge b, .hero-badge span')].map((el) => {
            const r = el.getBoundingClientRect();
            const [red, green, blue] = (/rgb\((\d+), (\d+), (\d+)\)/.exec(getComputedStyle(el).color) ?? []).slice(1).map(Number);
            return { what: `${el.closest('.hero-badge')!.className.split(' ')[1]} ${el.localName}`, need: el.localName === 'b' ? 3 : 4.5, colour: [red, green, blue], box: { x: r.left, y: r.top, w: r.width, h: r.height } };
          }),
        );
        expect(parts).toHaveLength(4);
        // The glass alone: the text's colour made transparent, so the blur behind it is unchanged.
        // Two frames, so the change is painted. The caret is left as it is: hiding it injects a
        // style the CSP blocks in WebKit.
        await page.evaluate(
          () =>
            new Promise((resolve) => {
              for (const el of document.querySelectorAll<HTMLElement>('.hero-badge b, .hero-badge span')) el.style.setProperty('color', 'transparent');
              requestAnimationFrame(() => requestAnimationFrame(resolve));
            }),
        );
        const image = decodePng(await page.screenshot({ caret: 'initial' }));
        // Device pixels: WebKit's project draws at 2×.
        const dpr = image.width / width;
        const lin = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
        const lum = ([r, g, b]: number[]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        const ratio = (a: number[], b: number[]) => {
          const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p);
          return (hi + 0.05) / (lo + 0.05);
        };
        const short: string[] = [];
        for (const part of parts) {
          let worst = Infinity;
          for (let y = Math.ceil(part.box.y * dpr); y < (part.box.y + part.box.h) * dpr; y++) {
            for (let x = Math.ceil(part.box.x * dpr); x < (part.box.x + part.box.w) * dpr; x++) {
              const o = (y * image.width + x) * 4;
              worst = Math.min(worst, ratio(part.colour, [image.data[o], image.data[o + 1], image.data[o + 2]]));
            }
          }
          if (worst < part.need) short.push(`${part.what}: ${worst.toFixed(2)}:1, needs ${part.need}:1`);
        }
        expect(short).toEqual([]);
      });
    }
  }
});
});
