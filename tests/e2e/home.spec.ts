// Step 4: Home, the route planner (PLAN §5). Sample data only; locations are synthetic.
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { care } from '../../src/content/care.ts';
import { home } from '../../src/content/home.ts';
import { places } from '../../src/content/places.ts';
import { fill } from '../../src/content/types.ts';
import { expect, test } from './fixtures.ts';
import { chromeSnapshot } from './helpers.ts';

const FAR = { latitude: 18.565, longitude: 120.79 }; // the prototype's "far" demo point

const field = (page: Page) => page.locator('#from');
const submit = (page: Page, lang: 'en' | 'fil' = 'en') => page.getByRole('button', { name: home.go[lang] });
const heading = (page: Page) => page.locator('.results h2');

// Your town (V40): a row's "In {town}" and sector words, and its distance, from the dictionaries.
const esc = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const inTown = (lang: 'en' | 'fil', town: string) => fill(places.rowInTown[lang], { town });
/** Today's sector words alone: "Government (free TB care)" or "Private (fees may apply)". */
const sectorOnly = (lang: 'en' | 'fil') => new RegExp(`^(${esc(care.gov[lang])}|${esc(care.priv[lang])})$`);
/** "about 5 km" / "mga 5 km": any distance a row or the heading could show. */
const aboutKm = (lang: 'en' | 'fil') => new RegExp(esc(care.about[lang]).replace(esc('{km}'), '[\\d,.]+ km'));

/** Records every value of data-drawn on the route, to see whether it animated. */
async function watchDrawn(page: Page) {
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { drawnSeen: string[] }).drawnSeen = seen;
    new MutationObserver(() => {
      const route = document.querySelector('.route');
      if (route) seen.push(route.getAttribute('data-drawn') ?? '');
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-drawn'] });
  });
}
const drawnSeen = (page: Page) => page.evaluate(() => (window as unknown as { drawnSeen: string[] }).drawnSeen);

/** Counts calls to the browser's location API. */
async function countLocationRequests(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { locationRequests: number };
    w.locationRequests = 0;
    const original = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    navigator.geolocation.getCurrentPosition = (...args: Parameters<Geolocation['getCurrentPosition']>) => {
      w.locationRequests += 1;
      original(...args);
    };
  });
}
const locationRequests = (page: Page) => page.evaluate(() => (window as unknown as { locationRequests: number }).locationRequests);

async function ready(page: Page, path = '/') {
  await page.goto(path);
  // The datalist fills once the facility list has loaded and the island has hydrated.
  await expect(page.locator('#tbph-places option').first()).toBeAttached();
}

test.describe('planner', () => {
  test('the lede is Design v2’s shorter one (V30), in both languages', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.hero-lede')).toHaveText('X-ray, TB test and free medicines near you.');
    await page.goto('/fil');
    await expect(page.locator('.hero-lede')).toHaveText('X-ray, TB test at libreng gamot na malapit sa iyo.');
  });

  test('an empty submit asks for a place and returns focus to the field', async ({ page }) => {
    await ready(page);
    await submit(page).click();
    const message = page.locator('#from-msg');
    await expect(message).toHaveText('Type your barangay or city, or use your location.');
    await expect(message).toHaveAttribute('role', 'alert');
    await expect(field(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveCSS('border-top-color', 'rgb(196, 32, 50)');
  });

  test('a typed city plans the route and moves focus to its heading', async ({ page, browserName }) => {
    await ready(page);
    await field(page).fill('Quezon City');
    // Safari's suggestion list takes the first Enter while it has matches; the second submits.
    // Native behaviour, as in the prototype.
    if (browserName === 'webkit') await field(page).press('Enter');
    await field(page).press('Enter');
    await expect(heading(page)).toBeFocused();
    // The nearest row is in Quezon City, which its row names: no "The nearest is … away." (V40).
    await expect(heading(page)).toHaveText('Your TB care route: 3 stops.');
    expect(new URL(page.url()).search).toBe('?need=all&near=Quezon+City');
    await expect(page.locator('.stop-title')).toHaveText(['1. Get a chest X-ray', '2. Give a sputum sample for a TB test', '3. Start free TB medicines']);
    await expect(page.locator('.route-step').first().locator('.info-line')).toHaveCount(0);
    await expect(page.locator('.info-line').first()).toContainText('No confirmed X-ray site near you yet.');
    await expect(page.locator('.route-notes')).toContainText('Sample data: places are pinned at approximate city centres');
  });

  test('place links carry only id and stop; Places links keep the matched place (Q4)', async ({ page }) => {
    await ready(page);
    await field(page).fill('Quezon City');
    await submit(page).click();
    for (const link of await page.locator('.facility-name a').all()) {
      expect(await link.getAttribute('href')).toMatch(/^\/place\/[a-z0-9-]+\?stop=[123]$/);
    }
    await expect(page.locator('.link-row').first()).toHaveAttribute('href', '/places?svc=xray&near=Quezon+City');
    const commute = page.locator('.facility-actions a').first();
    await expect(commute).toHaveAttribute('target', '_blank');
    await expect(commute).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=.+&travelmode=transit$/);
  });

  test('a listed abbreviation finds its place: "QC" plans from Quezon City', async ({ page }) => {
    await ready(page);
    await field(page).fill('QC');
    await submit(page).click();
    await expect(page.locator('.route-origin')).toHaveText('Quezon City');
    expect(new URL(page.url()).search).toBe('?need=all&near=Quezon+City');
  });

  test('typed text that matches no place stays out of the URL (Q4)', async ({ page }) => {
    await ready(page);
    await field(page).fill('12 Synthetic Street');
    await submit(page).click();
    await expect(heading(page)).toHaveText('No centers match your search.');
    await expect(heading(page)).toBeFocused();
    expect(new URL(page.url()).search).toBe('?need=all');
  });

  test('changing "I need" recomputes without animating', async ({ page }) => {
    await ready(page);
    await field(page).fill('Quezon City');
    await submit(page).click();
    await expect(page.locator('.route')).toHaveAttribute('data-drawn', 'true');
    await watchDrawn(page);
    await page.locator('label.choice', { hasText: 'Free TB medicines' }).click();
    await expect(page.getByRole('radio', { name: 'Free TB medicines', exact: true })).toBeChecked();
    await expect(heading(page)).toHaveText('Start free TB medicines');
    await expect(page.locator('.stop-title')).toHaveCount(0);
    expect(await drawnSeen(page)).not.toContain('false');
    expect(new URL(page.url()).search).toBe('?need=meds&near=Quezon+City');
    // Single-stop routes link places without a stop number.
    expect(await page.locator('.facility-name a').first().getAttribute('href')).toMatch(/^\/place\/[a-z0-9-]+$/);
  });

  test('a second route on the same page draws in again from the start (B33)', async ({ page }) => {
    await ready(page);
    await field(page).fill('Quezon City');
    await submit(page).click();
    await expect(page.locator('.route')).toHaveAttribute('data-drawn', 'true');
    await page.waitForTimeout(1900); // the first draw-in has finished
    await field(page).fill('Baguio');
    await submit(page).click();
    await expect(page.locator('.route-origin')).toHaveText('Baguio City');
    await expect(page.locator('.route')).toHaveAttribute('data-drawn', 'true');
    // Each rail segment starts again from empty (it waits 430, 860 or 1290 ms, then grows).
    const scales = await page.evaluate(() =>
      [1, 2, 3].map((i) => new DOMMatrix(getComputedStyle(document.querySelector(`.route-step[data-i="${i}"] .rail-fill`)!).transform).d),
    );
    for (const scale of scales) expect(scale).toBeLessThan(0.2);
    await expect.poll(() => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.route-step[data-i="3"] .rail-fill')!).transform).d), { timeout: 3000 }).toBeCloseTo(1);
  });

  test("each stop disc fills with opacity and a scale from 0.9 only (design v3), in the rail's teal once drawn (step 15.5)", async ({ page }) => {
    await ready(page);
    await field(page).fill('Quezon City');
    await submit(page).click();
    await expect(page.locator('.route')).toHaveAttribute('data-drawn', 'true');
    const disc = (i: number) =>
      page.evaluate((i) => {
        const el = document.querySelector(`.route-step[data-i="${i}"] .stop-disc`)!;
        const fill = getComputedStyle(el, '::after');
        const rail = getComputedStyle(document.querySelector(`.route-step[data-i="${i}"] .rail-fill`)!);
        const scale = fill.transform === 'none' ? 1 : new DOMMatrix(fill.transform).a;
        return {
          opacity: Number(fill.opacity),
          scale,
          animates: fill.transitionProperty,
          over: fill.transitionDuration,
          curve: fill.transitionTimingFunction,
          after: fill.transitionDelay,
          railTeal: fill.backgroundColor === rail.backgroundColor,
          discStill: getComputedStyle(el).transitionDuration,
        };
      }, i);
    // Disc 3 fills at 1,210ms, so just after the route appears it's still clear and at 0.9.
    const early = await disc(3);
    expect(early.opacity).toBeLessThan(0.2);
    expect(early.scale).toBeLessThan(0.95);
    await expect.poll(async () => (await disc(3)).opacity, { timeout: 3000 }).toBe(1);
    // Home.dc.html:420–421: opacity over 220ms, transform over 320ms, on --tb-ease, at (i + 1) × 430 − 80ms
    // (one delay, for both).
    const curve = 'cubic-bezier(0.23, 1, 0.32, 1)';
    for (const [i, after] of [[1, '0.35s'], [2, '0.78s'], [3, '1.21s']] as const) {
      expect(await disc(i), `disc ${i}`).toEqual({ opacity: 1, scale: 1, animates: 'opacity, transform', over: '0.22s, 0.32s', curve: `${curve}, ${curve}`, after, railTeal: true, discStill: '0s' });
    }
  });

  test('a new route draws in, and appears drawn at once under reduced motion', async ({ page }) => {
    await ready(page);
    await watchDrawn(page);
    await field(page).fill('Quezon City');
    await submit(page).click();
    await expect(page.locator('.route')).toHaveAttribute('data-drawn', 'true');
    expect((await drawnSeen(page))[0]).toBe('false');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ready(page);
    await watchDrawn(page);
    await field(page).fill('Baguio');
    await submit(page).click();
    await expect(heading(page)).toBeFocused();
    expect(await drawnSeen(page)).not.toContain('false');
    await expect(page.locator('.rail-fill').first()).toHaveCSS('transition-duration', '0s');
  });

  test('deep links restore the plan', async ({ page }) => {
    await ready(page, '/?need=test&near=Bangued%2C+Abra');
    await expect(field(page)).toHaveValue('Bangued, Abra');
    await expect(heading(page)).toHaveText('Give a sputum sample for a TB test');
    await expect(page.getByRole('radio', { name: 'TB test (sputum)', exact: true })).toBeChecked();
  });

  test('works with no sideways scroll at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    // In both languages, with the rows' "In Quezon City" / "Sa Quezon City" badges (V40).
    for (const lang of ['en', 'fil'] as const) {
      await ready(page, lang === 'en' ? '/' : '/fil');
      await field(page).fill('Quezon City');
      await submit(page, lang).click();
      await expect(heading(page)).toBeFocused();
      await expect(page.locator('section.route .facility .badge').first()).toHaveText(new RegExp(`^${esc(inTown(lang, 'Quezon City'))} · `));
      expect(await page.evaluate(() => document.documentElement.scrollWidth), lang).toBeLessThanOrEqual(320);
    }
  });
});

// Your town (V40), as on Find care: with a typed town, the route's rows in it say "In {town} · " and
// their sector, with no distance, and the heading leaves out "The nearest is … away." when the
// nearest row is in it. Rows in other towns keep their distance; a typed place with no town (a
// province) and "Use my location" change nothing. The sample's rows sit on their towns' points.

test.describe('your town (V40)', () => {
  for (const lang of ['en', 'fil'] as const) {
    test(`typed "Quezon City" (${lang}): every row is "${inTown(lang, 'Quezon City')} · …" with no distance, and no nearest sentence`, async ({ page }) => {
      await ready(page, lang === 'en' ? '/' : '/fil');
      await field(page).fill('Quezon City');
      await submit(page, lang).click();
      const route = page.locator('section.route');
      await expect(heading(page)).toHaveText(home.routeOf[lang]);
      // The sample's route from Quezon City: its three Quezon City clinics at each of the three stops.
      await expect(route.locator('.facility')).toHaveCount(9);
      const badge = new RegExp(`^${esc(inTown(lang, 'Quezon City'))} · (${esc(care.gov[lang])}|${esc(care.priv[lang])})$`);
      await expect(route.locator('.facility .badge')).toHaveText(Array(9).fill(badge));
      await expect(route.locator('.facility-dist')).toHaveCount(0);
      // The whole results area, not only the rows: no distance and no "The nearest is".
      await expect(route).not.toContainText(aboutKm(lang));
      await expect(route).not.toContainText(home.nearest[lang].split('{distance}')[0].trim());
    });
  }

  test('typed "Baguio City": its rows are in it; the La Trinidad row at each stop keeps "about 5 km"', async ({ page }) => {
    await ready(page);
    await field(page).fill('Baguio City');
    await submit(page).click();
    await expect(heading(page)).toHaveText('Your TB care route: 3 stops.');
    const route = page.locator('section.route');
    const laTrinidad = page.locator('a[href^="/place/benguet-general-hospital-la-trinidad"]');
    // Benguet General Hospital is in La Trinidad, about 5 km from Baguio City's point.
    const other = route.locator('.facility', { has: laTrinidad });
    await expect(other).toHaveCount(3);
    await expect(other.locator('.facility-dist')).toHaveText(['about 5 km', 'about 5 km', 'about 5 km']);
    await expect(other.locator('.badge')).toHaveText(Array(3).fill(sectorOnly('en')));
    const here = route.locator('.facility', { hasNot: laTrinidad });
    await expect(here).toHaveCount(6);
    await expect(here.locator('.badge')).toHaveText(Array(6).fill(/^In Baguio City · (Government \(free TB care\)|Private \(fees may apply\))$/));
    await expect(here.locator('.facility-dist')).toHaveCount(0);
  });

  test('typed "Bulacan", a province with no town: every row keeps its distance, and the heading its nearest', async ({ page }) => {
    await ready(page);
    await field(page).fill('Bulacan');
    await submit(page).click();
    await expect(heading(page)).toHaveText('Your TB care route: 3 stops. The nearest is about 13 km away.');
    const rows = page.locator('section.route .facility');
    const n = await rows.count();
    expect(n).toBeGreaterThan(0);
    await expect(rows.locator('.facility-dist')).toHaveText(Array(n).fill(aboutKm('en')));
    await expect(rows.locator('.badge')).toHaveText(Array(n).fill(sectorOnly('en')));
  });

  test('"Use my location" at Quezon City\'s own point: its rows keep their distance, none says "In …", and the heading its nearest', async ({ page, context }) => {
    // The town point Quezon City's rows sit on, from the sample's gazetteer (synthetic: no one's location).
    const gazetteer = JSON.parse(readFileSync('dist/data/gazetteer.json', 'utf8')) as { name: string; lat: number; lng: number }[];
    const qc = gazetteer.find((g) => g.name === 'Quezon City')!;
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: qc.lat, longitude: qc.lng });
    await ready(page);
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(heading(page)).toHaveText(/^Your TB care route: 3 stops\. The nearest is about 1 km away\.$/);
    const rows = page.locator('section.route .facility');
    await expect(rows).toHaveCount(9);
    // The same three Quezon City clinics as typed "Quezon City" lists.
    for (const link of await rows.locator('.facility-name a').all()) expect(await link.getAttribute('href')).toMatch(/-quezon-city\?stop=[123]$/);
    await expect(rows.locator('.facility-dist')).toHaveText(Array(9).fill(aboutKm('en')));
    await expect(rows.locator('.badge')).toHaveText(Array(9).fill(sectorOnly('en')));
  });
});

test.describe('location', () => {
  test('is asked for only on a tap, also for ?loc=gps links (Q4)', async ({ page }) => {
    await countLocationRequests(page);
    await ready(page, '/?loc=gps');
    await expect(page.getByRole('button', { name: 'Use my location' })).toBeVisible();
    expect(await locationRequests(page)).toBe(0);
  });

  test('denied: says so and returns focus to the field', async ({ page }) => {
    await countLocationRequests(page);
    await ready(page);
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(page.locator('#from-msg')).toHaveText('No problem. Type your barangay or city instead.');
    await expect(page.locator('#from-msg')).toHaveAttribute('role', 'status');
    await expect(field(page)).toBeFocused();
    expect(await locationRequests(page)).toBe(1);
  });

  test('granted: routes from "My location", with no coordinates in the URL', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation(FAR);
    await ready(page);
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(heading(page)).toBeFocused();
    await expect(field(page)).toHaveValue('My location');
    await expect(page.locator('.route-origin')).toHaveText('My location');
    await expect(page.locator('.info-line', { hasText: 'Nothing within 10 km' })).toHaveCount(2);
    expect(new URL(page.url()).search).toBe('?need=all&loc=gps');
    expect(page.url()).not.toMatch(/18\.5|120\.7/);
    await expect(page.locator('html')).toHaveAttribute('data-lang-switch', 'inplace');

    // Q4: emptying the field doesn't reuse the old fix.
    await field(page).fill('');
    await submit(page).click();
    await expect(page.locator('#from-msg')).toHaveText('Type your barangay or city, or use your location.');
    await expect(page.locator('.route')).toHaveCount(0);
    expect(new URL(page.url()).search).toBe('?need=all');
  });

  test('with a fix held, the language switches in place and matches a fresh Filipino page', async ({ page, context }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    // Same query as the switched page will have: the language links carry it.
    await ready(page, '/fil?need=all&loc=gps');
    const fresh = await chromeSnapshot(page);
    // The whole hero: the headline and lede (design v3 moved them out of the form) and, at 1280px, the badges.
    const freshText = await page.locator('#planner').innerText();

    await context.grantPermissions(['geolocation']);
    await context.setGeolocation(FAR);
    await ready(page);
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(heading(page)).toBeFocused();
    await page.evaluate(() => ((window as unknown as { stayed: boolean }).stayed = true));

    await page.locator('.site-header [data-lang-link="fil"]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fil');
    expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe('/fil?need=all&loc=gps');
    await expect(field(page)).toHaveValue('Ang aking lokasyon');
    await expect(heading(page)).toHaveText(/^Ang iyong daan sa gamutan sa TB: 3 hintuan\. Ang pinakamalapit ay mga \d+ km ang layo\.$/);
    expect(await chromeSnapshot(page)).toEqual(fresh);
    expect(await page.locator('#planner').innerText()).toBe(freshText);
    for (const link of await page.locator('main a[href^="/"]').all()) expect(await link.getAttribute('href')).toMatch(/^\/fil(\/|$|\?)/);
  });
});

test.describe('facility list errors (Q6)', () => {
  test.use({ expectedErrors: [/status of 503/] });

  test('a submit during a failed load is kept: focus goes to Try again, the route runs after it (B16)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/data/facilities.json', (route) => route.fulfill({ status: 503, body: '' }));
    await page.goto('/');
    await expect(page.locator('.results-error')).toBeVisible();
    await field(page).fill('Quezon City');
    await submit(page).click();
    const retry = page.getByRole('button', { name: 'Try again' });
    await expect(retry).toBeFocused();
    await expect(page.locator('.results-error')).toBeInViewport();
    await page.unroute('**/data/facilities.json');
    await retry.click();
    await expect(heading(page)).toHaveText('Your TB care route: 3 stops.');
    await expect(heading(page)).toBeFocused();
  });

  test('every submit during a failure brings the error up by the 70px / 60% rule; typing keeps the field (B47)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/data/facilities.json', (route) => route.fulfill({ status: 503, body: '' }));
    await page.goto('/');
    await expect(page.locator('.results-error')).toBeVisible();
    const retry = page.getByRole('button', { name: 'Try again' });
    const inBand = async () => {
      const top = (await page.locator('.results-error').boundingBox())!.y;
      return top >= 70 && top <= 844 * 0.6;
    };
    await field(page).fill('Quezon City');
    await submit(page).click();
    await expect(retry).toBeFocused();
    await expect.poll(inBand).toBe(true); // a smooth scroll
    // Back to the field and submit again: Try again again.
    await field(page).focus();
    await submit(page).click();
    await expect(retry).toBeFocused();
    // Back to the field and type: the field keeps focus.
    await field(page).focus();
    await field(page).pressSequentially(' North');
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveValue('Quezon City North');
  });

  test('a submit while loading, then a failure, then a submit: Try again (B47)', async ({ page }) => {
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/data/facilities.json', async (route) => {
      await held;
      await route.fulfill({ status: 503, body: '' });
    });
    await page.goto('/');
    // The Planner hydrates before the list arrives (it's held): fill only once it listens.
    await expect(page.locator('astro-island[component-url*="Planner"]')).not.toHaveAttribute('ssr');
    await field(page).fill('Quezon City');
    await submit(page).click();
    await expect(page.locator('.results-status')).toBeVisible();
    release();
    await expect(page.locator('.results-error')).toBeVisible();
    await field(page).focus();
    await submit(page).click();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();
  });

  test('a failed load shows "Try again", never the sample; retrying neither re-prompts nor loses the field', async ({ page }) => {
    await countLocationRequests(page);
    await page.route('**/data/facilities.json', (route) => route.fulfill({ status: 503, body: '' }));
    await page.goto('/?near=Quezon+City&loc=gps');
    const alert = page.locator('.results-error');
    await expect(alert).toContainText('The list could not be loaded. Check your connection and try again.');
    await expect(page.locator('#tbph-places option')).toHaveCount(0);

    await field(page).fill('Baguio');
    await page.unroute('**/data/facilities.json');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('#tbph-places option').first()).toBeAttached();
    await expect(alert).toHaveCount(0);
    // Focus isn't dropped when "Try again" goes: it lands on the field (B8).
    await expect(field(page)).toBeFocused();
    // The URL's place doesn't overwrite what the reader typed, and nothing asks for location.
    await expect(field(page)).toHaveValue('Baguio');
    expect(await locationRequests(page)).toBe(0);
    await submit(page).click();
    await expect(heading(page)).toHaveText(/^Your TB care route: 3 stops\./);
    expect(new URL(page.url()).search).toBe('?near=Baguio+City&need=all');
  });
});

test.describe('look', () => {
  test('frosted planner sheet turns solid under more contrast', async ({ page }) => {
    await ready(page);
    const sheet = page.locator('.planner-sheet');
    await expect(sheet).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.68)'); // --glass-fill, calm's (V38)
    await page.emulateMedia({ contrast: 'more' });
    await expect(sheet).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  });

  test('controls are as specced: field 58px, location 48px, rows 56px, primary 58px', async ({ page }) => {
    await ready(page);
    expect((await field(page).boundingBox())?.height).toBe(58);
    expect((await page.locator('.locate').boundingBox())?.height).toBe(48);
    for (const h of await page.locator('.choice').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(56);
    expect((await submit(page).boundingBox())?.height).toBe(58);
  });
});

test.describe('language switch from a typed-place route (audit B17)', () => {
  test('keeps the reader at the same stop, without drawing the route in again', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ready(page);
    await field(page).fill('Quezon City');
    await submit(page).click();
    await expect(heading(page)).toBeFocused();
    // Read down to stop 2.
    const stop2 = page.locator('.stop-title').nth(1);
    await stop2.evaluate((el) => scrollBy({ top: el.getBoundingClientRect().top - 200, behavior: 'instant' }));
    await page.waitForTimeout(400);
    const before = (await stop2.boundingBox())!.y;
    // A tap on the visible header link (Playwright's click would first scroll it into view).
    await page.locator('.site-header [data-lang-link="fil"]').evaluate((link: HTMLElement) => link.click());
    await expect(page).toHaveURL(/\/fil\?/);
    await expect(page.locator('.stop-title').nth(1)).toBeVisible();
    await expect.poll(async () => Math.abs((await page.locator('.stop-title').nth(1).boundingBox())!.y - before)).toBeLessThan(40);
    const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && (a.effect as KeyframeEffect | null)?.target instanceof Element && (a.effect as KeyframeEffect).target!.closest('.route')).length);
    expect(running).toBe(0);
  });
});

test.describe('hover on touch screens (audit B29)', () => {
  test('a tap leaves no hover colour behind; a mouse hover still shows it', async ({ browser, page }) => {
    const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, permissions: [] });
    const phone = await touch.newPage();
    await phone.goto('/');
    await expect(phone.locator('#tbph-places option').first()).toBeAttached();
    const locate = phone.getByRole('button', { name: 'Use my location' });
    const rest = await locate.evaluate((el) => getComputedStyle(el).backgroundColor);
    await locate.tap();
    await expect(phone.locator('#from-msg')).toHaveText('No problem. Type your barangay or city instead.');
    expect(await locate.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(rest);
    await touch.close();

    await page.setViewportSize({ width: 1280, height: 800 });
    await ready(page);
    const button = page.getByRole('button', { name: 'Use my location' });
    const before = await button.evaluate((el) => getComputedStyle(el).backgroundColor);
    await button.hover();
    await expect.poll(() => button.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(before);
  });
});
