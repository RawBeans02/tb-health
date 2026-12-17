// Step 6: place pages (PLAN §5). Sample data only.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { place } from '../../src/content/place.ts';
import { fill } from '../../src/content/types.ts';
import { expect, FIXED_NOW, test } from './fixtures.ts';

const ID = 'bangued-rural-health-unit-abra';
const PATH = `/place/${ID}`;

/** Sums layout shifts (Chromium's Layout Instability API) from the start of the page. */
async function trackShifts(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { shift: number };
    w.shift = 0;
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!entry.hadRecentInput) w.shift += entry.value;
      }).observe({ type: 'layout-shift', buffered: true });
    } catch {
      // Not supported here.
    }
  });
}

test.describe('place page', () => {
  // The clock is fixed (fixtures.ts), as in the note's tests below, so none of these changes when
  // a date passes (V39): Bangued's is 31 Dec 2026.
  test.use({ fixedNow: FIXED_NOW });

  test('shows the place, its actions, services and details', async ({ page }) => {
    await page.goto(PATH);
    await expect(page).toHaveTitle('Bangued Rural Health Unit | TB PH');
    await expect(page.locator('h1')).toHaveText('Bangued Rural Health Unit');
    await expect(page.locator('h1')).toHaveCSS('color', 'rgb(29, 29, 31)'); // --title (V38)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://tb-ph.example${PATH}`);
    // V40: today's sector words, then the clinic's town.
    await expect(page.locator('.place-meta .badge')).toHaveText('Government (free TB care) · in Bangued');
    await expect(page.locator('.place-address')).toHaveText('Actividad Economia St. Zone 3, Bangued, Abra');

    const commute = page.getByRole('link', { name: 'Commute directions: Bangued Rural Health Unit' });
    await expect(commute).toHaveAttribute('href', /travelmode=transit$/);
    expect((await commute.boundingBox())?.height).toBe(58);
    await expect(page.getByRole('link', { name: 'Walk: Bangued Rural Health Unit' })).toHaveAttribute('href', /travelmode=walking$/);
    await expect(page.getByRole('link', { name: 'Drive: Bangued Rural Health Unit' })).toHaveAttribute('href', /travelmode=driving$/);
    // 074 and an 8-digit landline: 11 digits with the 0.
    await expect(page.getByRole('link', { name: /^Call before you go: Bangued Rural Health Unit, / })).toHaveAttribute('href', 'tel:+637461401845');

    await expect(page.locator('.service-name')).toHaveText(['Chest X-ray', 'TB test (sputum)', 'Free TB medicines']);
    await expect(page.locator('.detail-row dt')).toHaveText(['Hours', 'Phone', 'Region', 'Accreditation until']);
    await expect(page.locator('.detail-row dd')).toHaveText(['Not listed. Call first.', '07461401845', 'Cordillera (CAR)', '31 December 2026']);
    await expect(page.locator('.footnotes')).toContainText('Sample data: places are pinned at approximate city centres');
    await expect(page.locator('.footnotes')).toContainText("The pin sits inside Bangued, not at the clinic's address.");
    await expect(page.locator('main .install-entry')).toBeVisible();
    // V40: the town boundaries' credit, its own line under the OpenStreetMap one.
    await expect(page.locator('.site-footer-sources p').nth(1)).toHaveText('Clinic positions: © OpenStreetMap contributors');
    await expect(page.locator('.site-footer-sources p').nth(2)).toHaveText('Map: boundaries from NAMRIA and PSA (OCHA COD-AB)');
    await expect(page.locator('.stop-panel')).toBeHidden();
    await expect(page.getByRole('link', { name: 'Find TB care' }).first()).toHaveAttribute('href', '/');
  });

  test('a number that can be dialled gets a Call link: an NCR landline with +632, without its local', async ({ page }) => {
    await page.goto('/place/lung-center-of-the-philippines-lcp-quezon-city');
    await expect(page.getByRole('link', { name: 'Call before you go: Lung Center of the Philippines (LCP), 8924-6101 loc 1856-1857' })).toHaveAttribute('href', 'tel:+63289246101');
  });

  test('in Filipino, with Filipino labels, date and links', async ({ page }) => {
    await page.goto(`/fil${PATH}`);
    await expect(page.locator('html')).toHaveAttribute('lang', 'fil');
    await expect(page.locator('.detail-row dt')).toHaveText(['Oras', 'Telepono', 'Rehiyon', 'Accredited hanggang']);
    await expect(page.locator('.detail-row dd').last()).toHaveText('31 Disyembre 2026');
    await expect(page.locator('.install-row')).toHaveAttribute('href', '/fil/install');
  });

  test('a valid stop shows the route motif before paint, with no layout shift', async ({ page, browserName }) => {
    await trackShifts(page);
    await page.goto(`${PATH}?stop=2`);
    await expect(page.locator('html')).toHaveAttribute('data-stop', '2');
    await expect(page.locator('.stop-label:visible')).toHaveText("You're at stop 2 of 3");
    await expect(page.locator('.motif-step[data-n="2"] .motif-name')).toHaveCSS('font-weight', '700');
    await expect(page.locator('.motif-step[data-n="3"] .motif-disc')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    // Opened directly: there's no route to go back to, so the link says where it goes (B18).
    await expect(page.locator('.back-link')).toHaveText(/Find TB care/);
    await page.waitForLoadState('load');
    if (browserName === 'chromium') expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBe(0);
  });

  test('ignores an invalid stop', async ({ page }) => {
    await page.goto(`${PATH}?stop=9`);
    await expect(page.locator('html')).not.toHaveAttribute('data-stop');
    await expect(page.locator('.stop-panel')).toBeHidden();
  });

  test('after a language switch at a stop, the link is the Filipino home label (B18)', async ({ page }) => {
    await page.goto(`${PATH}?stop=2`);
    await page.locator('.site-header [data-lang-link="fil"]').click();
    await expect(page).toHaveURL(new RegExp(`/fil${PATH}\\?stop=2$`));
    await expect(page.locator('.back-link')).toHaveText(/Hanapin ang gamutan/);
    await expect(page.locator('.back-link')).toHaveAttribute('href', '/fil');
  });

  test('"Back to your route" returns to the route on Home', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#tbph-places option').first()).toBeAttached();
    await page.locator('#from').fill('Bangued, Abra');
    await page.getByRole('button', { name: 'Show me where to go' }).click();
    await page.locator('.facility-name a').first().click();
    await expect(page).toHaveURL(/\/place\/[a-z0-9-]+\?stop=1$/);
    await page.getByRole('link', { name: 'Back to your route' }).click();
    await expect(page).toHaveURL(/\/\?need=all&near=Bangued%2C\+Abra$/);
    await expect(page.locator('.results h2')).toHaveText(/^Your TB care route: 3 stops\./);
  });

  test('shows a distance only from a typed place in the URL (Q4b)', async ({ page }) => {
    const gazetteer: string[] = [];
    page.on('request', (r) => r.url().includes('/data/gazetteer.json') && gazetteer.push(r.url()));
    await page.goto(PATH);
    await expect(page.locator('h1')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(gazetteer).toHaveLength(0);
    await expect(page.locator('.place-dist')).toHaveCount(0);

    await page.goto(`${PATH}?near=Baguio`);
    await expect(page.locator('.place-dist')).toHaveText(/^about \d+ km$/);
    await page.goto(`${PATH}?near=12%20Synthetic%20Street`);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('.place-dist')).toHaveCount(0);
  });

  test("no distance from a typed `near` in the clinic's own town; one from another town (V40)", async ({ page }) => {
    // A Quezon City clinic, with ?near= typed into the address: no link on the site adds it (Q4a).
    const QC = '/place/east-avenue-medical-center-idots-clinic-quezon-city';
    // Only once the gazetteer has come and been read can "no distance" mean anything.
    const gazetteer = page.waitForResponse((r) => new URL(r.url()).pathname === '/data/gazetteer.json');
    await page.goto(`${QC}?near=Quezon+City`);
    expect((await gazetteer).ok()).toBe(true);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('.place-meta .badge')).toHaveText(/ · in Quezon City$/);
    await expect(page.locator('.place-dist')).toHaveCount(0);

    await page.goto(`${QC}?near=Baguio`);
    await expect(page.locator('.place-dist')).toHaveText(/^about \d+ km$/);
  });

  test('copies the address for Sakay.ph, then opens it', async ({ page, context, browserName }) => {
    await context.route('https://sakay.ph/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>sakay</title>' }));
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(PATH);
    const opened = context.waitForEvent('page');
    await page.getByRole('button', { name: 'Copy address for Sakay.ph' }).click();
    expect((await opened).url()).toBe('https://sakay.ph/');
    const status = page.locator('.place-copied');
    if (browserName === 'chromium') {
      await expect(status).toHaveText('Copied. Paste it into Sakay.ph.');
      // The address alone: the clinic's name may say "TB DOTS", and the About page says we copy the address (Q5).
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Actividad Economia St. Zone 3, Bangued, Abra');
    } else {
      await expect(status).toHaveText(/^(Copied\. Paste it into Sakay\.ph\.|Copy this address into Sakay\.ph: Actividad Economia St\. Zone 3, Bangued, Abra)$/);
    }
  });

  test('shows the offline line, and hides the install row in the installed app', async ({ page }) => {
    await page.goto(PATH);
    await page.context().setOffline(true);
    await expect(page.locator('.offline-line')).toHaveText(/You're offline\. Showing the saved details for this center\./);
    await page.context().setOffline(false);
    await page.evaluate(() => document.documentElement.setAttribute('data-standalone', 'true'));
    await expect(page.locator('main .install-entry')).toBeHidden();
  });

  test('has no sideways scroll at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`${PATH}?stop=3`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
});

// V39: the note under a passed accreditation date, decided in the browser. Bangued's date is
// 31 Dec 2026 and Manila's midnight is 16:00 UTC, so the clock is fixed on either side of 1 Jan
// 00:00 in Manila, in every test, so none of them flips with the real date.
test.describe('the passed-date note (V39, V41)', () => {
  const LAST_MOMENT = new Date('2026-12-31T15:59:00Z'); // 31 Dec, 23:59 in Manila: the date itself
  const DAY_AFTER = new Date('2026-12-31T16:00:00Z'); // 1 Jan 2027, 00:00 in Manila
  const LATER = 'baguio-general-hospital-and-medical-center-baguio-city'; // 31 Dec 2028
  const note = (page: Page) => page.locator('.accr-passed');
  // V41: the note names Bangued's accreditation date, as the details list shows it.
  const NOTE_EN = fill(place.accrPassed.en, { date: '31 December 2026' });
  const NOTE_FIL = fill(place.accrPassed.fil, { date: '31 Disyembre 2026' });
  /**
   * The island has hydrated and its effects have run, so a missing note is the rule's answer,
   * not a page still loading. Preact runs effects after the next frame (or 100 ms without one),
   * so this waits past both once Astro has hydrated the island.
   */
  async function hydrated(page: Page) {
    await expect(page.locator('astro-island:has(.place)')).not.toHaveAttribute('ssr');
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 200)))));
  }

  test('shows right under "Accreditation until" once the date has passed, in English and Filipino', async ({ page }) => {
    await page.clock.setFixedTime(DAY_AFTER);
    await page.goto(PATH);
    await expect(note(page)).toHaveText(NOTE_EN);
    // Straight after the details list, whose last row is the date; the date still shows.
    const before = await note(page).evaluate((el) => {
      const list = el.previousElementSibling;
      return list?.tagName === 'DL' ? [list.lastElementChild?.querySelector('dt')?.textContent, list.lastElementChild?.querySelector('dd')?.textContent] : null;
    });
    expect(before).toEqual(['Accreditation until', '31 December 2026']);
    // The page's own note text: the footnotes' colour and size, no colour of its own (V38).
    const look = (selector: string) => page.locator(selector).first().evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).fontSize]);
    expect(await look('.accr-passed')).toEqual(await look('.footnotes'));
    await expect(note(page)).not.toHaveCSS('color', 'rgb(196, 32, 50)'); // not TB red

    await page.goto(`/fil${PATH}`);
    await expect(note(page)).toHaveText(NOTE_FIL);
    await expect(page.locator('.detail-row dd').last()).toHaveText('31 Disyembre 2026');
  });

  test('not on the date itself, nor where the date is still ahead', async ({ page }) => {
    await page.clock.setFixedTime(LAST_MOMENT);
    await page.goto(PATH);
    await hydrated(page);
    await expect(page.locator('.detail-row dd').last()).toHaveText('31 December 2026');
    await expect(note(page)).toHaveCount(0);

    await page.clock.setFixedTime(DAY_AFTER);
    await page.goto(`/fil/place/${LATER}`);
    await hydrated(page);
    await expect(page.locator('.detail-row dd').last()).toHaveText('31 Disyembre 2028');
    await expect(note(page)).toHaveCount(0);
  });

  test.describe('by Manila\'s date, not the visitor\'s', () => {
    test.describe('behind Manila', () => {
      test.use({ timezoneId: 'America/Los_Angeles' });
      test("shows while the visitor's own date is still 31 Dec", async ({ page }) => {
        await page.clock.setFixedTime(new Date('2026-12-31T16:30:00Z')); // 08:30 on 31 Dec in Los Angeles
        await page.goto(PATH);
        expect(await page.evaluate(() => new Date().getDate())).toBe(31);
        await expect(note(page)).toHaveText(NOTE_EN);
      });
    });
    test.describe('ahead of Manila', () => {
      test.use({ timezoneId: 'Pacific/Kiritimati' });
      test("doesn't show while the visitor's own date is already 1 Jan", async ({ page }) => {
        await page.clock.setFixedTime(new Date('2026-12-31T15:30:00Z')); // 05:30 on 1 Jan in Kiritimati
        await page.goto(PATH);
        await hydrated(page);
        expect(await page.evaluate(() => new Date().getDate())).toBe(1);
        await expect(note(page)).toHaveCount(0);
      });
    });
  });

  test('the saved (offline) view of a place shows it the same way', async ({ page }) => {
    // What the service worker does offline for a place page it hasn't saved: it serves the place
    // shell at the page's address, and the shell renders the place from the facility list.
    const shell = await page.request.get('/place');
    expect(shell.ok()).toBe(true);
    const html = await shell.text();
    await page.route(`**/place/${ID}`, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: html }));
    await page.clock.setFixedTime(DAY_AFTER);
    await page.goto(PATH);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0); // the shell: the built page has one
    await expect(page.locator('h1')).toHaveText('Bangued Rural Health Unit');
    await expect(page.locator('.detail-row dd').last()).toHaveText('31 December 2026');
    await expect(note(page)).toHaveText(NOTE_EN);
  });

  test('the note moves nothing in view as it appears', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', "Chromium's Layout Instability API");
    await trackShifts(page);
    await page.clock.setFixedTime(DAY_AFTER);
    await page.goto(`${PATH}?stop=2`);
    await expect(note(page)).toBeVisible();
    await page.waitForLoadState('load');
    expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBe(0);
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`axe passes with the note showing, in ${colorScheme}, in English and Filipino`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'axe reads the DOM: one engine is enough');
      await page.emulateMedia({ colorScheme });
      await page.clock.setFixedTime(DAY_AFTER);
      for (const path of [PATH, `/fil${PATH}`]) {
        for (const width of [390, 1280]) {
          await page.setViewportSize({ width, height: 820 });
          await page.goto(path, { waitUntil: 'networkidle' });
          await expect(note(page)).toBeVisible();
          // WCAG 2.2 AA rules, as axe tags them (qa.spec.ts).
          const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
          expect(results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(', ')}`), `${path} at ${width}px`).toEqual([]);
        }
      }
    });
  }
});

test.describe('missing place', () => {
  test.use({ expectedErrors: [/status of 404/] });

  for (const [path, lang, h1, more] of [
    ['/place/no-such-place', 'en', "This place isn't on the list.", '/places'],
    ['/fil/place/wala-nito', 'fil', 'Wala sa listahan ang lugar na ito.', '/fil/places'],
  ] as const) {
    test(`${path} is a 404 in ${lang}`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('h1')).toHaveText(h1);
      await expect(page.locator('main .btn--primary')).toHaveAttribute('href', more);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    });
  }
});
