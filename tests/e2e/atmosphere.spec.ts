// Step 17, the lead's answers of 18 Nov 2026 (5, then 2): marks that carry meaning (Teal, Teal as a
// foreground, Dot and TB red, and since V38 "you are here", --here, which was TB red; as a fill, an
// edge, a ring, an SVG fill or stroke, on the element or its ::before or ::after) reach 3:1 against what they sit on, where that is the page's atmosphere
// (.page, tokens.css --canvas-bg) or Home's backdrop (.planner-map). axe can't measure a gradient,
// and the unit tests can't know where a mark lands on one, so this reads the page: everything but
// the atmosphere and the backdrop is hidden, a screenshot is taken, and the pixel under each mark's
// centre and just outside its four sides is read; the worst of the five counts. A mark on a white
// group, the glass or the map isn't on the atmosphere: those pairs are fixed and tested in
// contrast.test.ts. Text is contrast.test.ts's too (every text colour on every atmosphere stop).
//
// Each exception is named, with its reason, and must still match something: one that matches
// nothing has gone stale and fails, so it can't hide a later mark. A meaningful mark under 3:1
// that isn't listed fails, and is a stop for the lead (a design value). Chromium only: it measures
// the paint, which one engine is enough for. Against the sample build (npm run build:sample).
import type { Page } from '@playwright/test';
import { decodePng } from '../../scripts/compare-screens.mjs';
import { expect, FIXED_NOW, test } from './fixtures.ts';

// The clock is fixed (fixtures.ts), so the place page here doesn't change when its accreditation date passes (V39).
test.use({ fixedNow: FIXED_NOW });

test.skip(({ browserName }) => browserName !== 'chromium', 'it measures the paint: one engine is enough');
test.use({ expectedErrors: [/status of 404/] });

type Setup = (page: Page, fil: boolean) => Promise<void>;
const STATES: [string, Setup][] = [
  ['/', async () => {}],
  [
    '/?plan',
    async (page) => {
      await page.locator('#from').fill('Quezon City');
      await page.locator('#planner button[type="submit"]').click();
      await expect(page.locator('.route-origin')).toBeVisible();
    },
  ],
  [
    '/places',
    async (page) => {
      await expect(page.locator('.places-results .facility').first()).toBeVisible();
    },
  ],
  ['/place/bangued-rural-health-unit-abra?stop=1', async () => {}],
  ['/place/bangued-rural-health-unit-abra?stop=2', async () => {}],
  ['/place/bangued-rural-health-unit-abra?stop=3', async () => {}],
  ['/check', async () => {}],
  ['/check?start', async (page, fil) => page.getByRole('button', { name: fil ? 'Simulan' : 'Start' }).click()],
  ['/learn', async () => {}],
  ['/data', async () => {}],
  ['/about', async () => {}],
  ['/install', async () => {}],
  ['/no-such-page', async () => {}],
];

/**
 * Named exceptions: a mark that matches one isn't held to 3:1, for the reason given. Check's
 * progress bar had one (2.97:1 on design v3's dark atmosphere, accepted on 18 Nov 2026); with the
 * calm colours its teal clears 3:1 (V38), so it's held to 3:1 again.
 */
const EXCEPTIONS: { selector: string; states: string[]; reason: string }[] = [
  {
    selector: '.planner-map .map-route',
    states: ['/', '/?plan'],
    reason: "Home's backdrop: the route line through the lungs, in a layer hidden from assistive technology, purely decorative.",
  },
  {
    selector: '.planner-map .map-dot',
    states: ['/', '/?plan'],
    reason: "Home's backdrop: the three stop discs below the lungs, decorative, in the same hidden layer (the red dot left it, V26).",
  },
];

const WIDTHS = [320, 360, 390, 768, 1280];
/** Below this the atmosphere is flat Canvas (calm's, V38: light 560px, dark 600px), unless Home's backdrop runs further. */
const FLAT_FROM = 1000;
const fil = (route: string) => (route === '/' ? '/fil' : route.startsWith('/?') ? `/fil${route.slice(1)}` : `/fil${route}`);
const lin = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
const lum = ([r, g, b]: number[]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a: number[], b: number[]) => {
  const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
};

type Mark = { what: string; colour: number[]; box: { x: number; y: number; w: number; h: number }; exception: string | null; onBackdrop: boolean };

/** The marks on the atmosphere or Home's backdrop, down to `limit`, and the selectors they match. */
function findMarks(page: Page, limit: number) {
  return page.evaluate(
    ({ limit, exceptions }) => {
      const probe = document.createElement('span');
      document.body.append(probe);
      const meaning = new Set(
        ['--teal', '--teal-ink', '--dot', '--tb-red', '--here'].map((token) => {
          probe.style.color = `var(${token})`;
          return getComputedStyle(probe).color;
        }),
      );
      probe.remove();
      const rgb = (value: string) => (/^rgb\((\d+), (\d+), (\d+)\)$/.exec(value) ?? []).slice(1).map(Number);
      const paints = (s: CSSStyleDeclaration, svg: boolean) => {
        const out: [string, string][] = [];
        if (meaning.has(s.backgroundColor)) out.push(['fill', s.backgroundColor]);
        for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
          if (parseFloat(s[`border${side}Width`]) > 0 && meaning.has(s[`border${side}Color`])) out.push(['edge', s[`border${side}Color`]]);
        }
        for (const [colour] of s.boxShadow.matchAll(/rgb\(\d+, \d+, \d+\)/g)) if (meaning.has(colour)) out.push(['ring', colour]);
        if (svg) for (const p of ['fill', 'stroke'] as const) if (meaning.has(s[p])) out.push([p, s[p]]);
        return out;
      };
      // A box with a background of its own, or one that floats, stands between a mark and the atmosphere.
      const boxed = (el: Element | null) => {
        for (let a = el; a && !a.classList.contains('page'); a = a.parentElement) {
          if (a.classList.contains('planner-map')) return false;
          const s = getComputedStyle(a);
          const alpha = /rgba\([^)]*,\s*([\d.]+)\)/.exec(s.backgroundColor)?.[1];
          if ((s.backgroundColor !== 'rgba(0, 0, 0, 0)' && alpha !== '0') || s.backgroundImage !== 'none') return true;
          if (s.position === 'fixed' || s.position === 'sticky' || a.closest('.site-header, .tab-bar, .map-frame')) return true;
        }
        return false;
      };
      const marks: Mark[] = [];
      for (const el of document.querySelectorAll<HTMLElement | SVGElement>('.page *')) {
        if (!el.getClientRects().length) continue;
        const s = getComputedStyle(el);
        if (s.visibility === 'hidden' || Number(s.opacity) === 0) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || r.top + scrollY > limit) continue;
        const exception = exceptions.find((selector) => el.matches(selector)) ?? null;
        const onBackdrop = !!el.closest('.planner-map');
        const label = `${el.localName}${[...el.classList].map((c) => `.${c}`).join('')}`;
        const box = { x: r.left, y: r.top + scrollY, w: r.width, h: r.height };
        const found: [string, string][] = [];
        if (!boxed(el.parentElement)) found.push(...paints(s, el instanceof SVGElement));
        if (!boxed(el)) {
          for (const pseudo of ['::before', '::after']) {
            const ps = getComputedStyle(el, pseudo);
            if (ps.content === 'none' || ps.content === 'normal' || ps.display === 'none') continue;
            found.push(...paints(ps, false).map(([kind, colour]): [string, string] => [`${pseudo} ${kind}`, colour]));
          }
        }
        for (const [kind, colour] of found) marks.push({ what: `${label} ${kind}`, colour: rgb(colour), box, exception, onBackdrop });
      }
      return marks;
    },
    { limit, exceptions: EXCEPTIONS.map((e) => e.selector) },
  );
}

/** The atmosphere and Home's backdrop alone, down to `limit`, as RGBA pixels. */
async function background(page: Page, width: number, limit: number) {
  await page.evaluate(() => {
    scrollTo({ top: 0, behavior: 'instant' });
    for (const el of document.querySelectorAll<HTMLElement>('.page *')) el.style.setProperty('visibility', 'hidden', 'important');
    for (const el of document.querySelectorAll<HTMLElement>('.planner-map, .planner-map *')) el.style.setProperty('visibility', 'visible', 'important');
  });
  const png = await page.screenshot({ fullPage: true, clip: { x: 0, y: 0, width, height: limit } });
  return decodePng(png);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of WIDTHS) {
    test(`${scheme} at ${width}px, English and Filipino: every meaningful mark on the atmosphere or Home's backdrop reaches 3:1, but the named exceptions`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 900 });
      const under: string[] = [];
      const unnamed: string[] = [];
      const matched = new Set<string>();
      const expected = new Set<string>();
      for (const [route, setup] of STATES) {
        for (const lang of ['en', 'fil'] as const) {
          const path = lang === 'fil' ? fil(route) : route;
          await page.goto(path.replace(/\?(plan|start)$/, ''));
          await page.evaluate(() => document.fonts.ready.then(() => undefined));
          await setup(page, lang === 'fil');
          for (const e of EXCEPTIONS) if (e.states.includes(route)) expected.add(e.selector);
          const limit = await page.evaluate((flat) => {
            const hero = document.querySelector('#planner');
            return Math.ceil(Math.max(flat, hero ? hero.getBoundingClientRect().bottom + scrollY : 0));
          }, FLAT_FROM);
          const marks = await findMarks(page, limit);
          for (const m of marks) if (m.exception) matched.add(m.exception);
          // Home's backdrop is decorative throughout: anything drawn on it needs a named reason.
          for (const m of marks) if (m.onBackdrop && !m.exception) unnamed.push(`${path}: ${m.what} on the backdrop`);
          const held = marks.filter((m) => !m.exception && !m.onBackdrop);
          if (!held.length) continue;
          const image = await background(page, width, limit);
          const pixel = (x: number, y: number) => {
            const px = Math.max(0, Math.min(image.width - 1, Math.round(x)));
            const py = Math.max(0, Math.min(image.height - 1, Math.round(y)));
            const o = (py * image.width + px) * 4;
            return [image.data[o], image.data[o + 1], image.data[o + 2]];
          };
          for (const m of held) {
            const { x, y, w, h } = m.box;
            const points = [[x + w / 2, y + h / 2], [x - 2, y + h / 2], [x + w + 2, y + h / 2], [x + w / 2, y - 2], [x + w / 2, y + h + 2]];
            const worst = Math.min(...points.map(([px, py]) => ratio(m.colour, pixel(px, py))));
            if (worst < 3) under.push(`${path}: ${m.what} rgb(${m.colour.join(', ')}) at y ${Math.round(y)}, ${worst.toFixed(2)}:1`);
          }
        }
      }
      // All three, so one run shows every problem.
      expect.soft(under, 'meaningful marks under 3:1 on the atmosphere (a stop: a design value)').toEqual([]);
      expect.soft(unnamed, "marks on Home's backdrop without a named reason").toEqual([]);
      expect.soft([...expected].filter((selector) => !matched.has(selector)), 'named exceptions that match nothing any more').toEqual([]);
    });
  }
}
