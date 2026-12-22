// Step 5: Places (PLAN §5). Sample data; synthetic locations; map tiles served locally so
// tests never contact OpenStreetMap.
import type { Browser, Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const count = (page: Page) => page.locator('.places-toolbar h2');
const rows = (page: Page) => page.locator('.places-results .facility');

async function ready(page: Page, path = '/places') {
  await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG_1X1 }));
  await page.goto(path);
  // A typed town in the URL (?near=) puts its places first, and the count says so (V40).
  await expect(count(page)).toHaveText(/^93 places( · your town first)?$/);
}

test.describe('list', () => {
  test('lists 20 at a time, each with all three services, and links places by id only (Q4a)', async ({ page }) => {
    await ready(page);
    await expect(rows(page)).toHaveCount(20);
    const chips = (await rows(page).first().locator('.chip').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());
    expect(chips).toEqual(['Chest X-ray: Call to confirm', 'TB test (sputum): Collects your sample or refers you', 'Free TB medicines: ✓ Offers this']);
    for (const link of await page.locator('.facility-name a').all()) expect(await link.getAttribute('href')).toMatch(/^\/place\/[a-z0-9-]+$/);
    await page.getByRole('button', { name: 'Show more centers (73 left)' }).click();
    await expect(rows(page)).toHaveCount(40);
    await expect(page.locator('.footnotes')).toContainText('Sample list: 93 of about 2,100 accredited centers, from 5 regions.');
    await expect(page.locator('.footnotes')).toContainText('Each place is pinned inside its town or city, not at its address, so distances are to the town, not to the clinic.');
  });

  test('filters by service, type, region, province and words; "Clear filters" resets them', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await ready(page);
    const panel = page.locator('.filters-panel');
    await expect(panel).toBeVisible();
    await expect(page.locator('.filters-button')).toBeHidden();

    await page.getByRole('group', { name: 'Type' }).first().getByRole('button', { name: 'Private' }).click();
    const privateCount = Number((await count(page).innerText()).split(' ')[0]);
    expect(privateCount).toBeGreaterThan(0);
    expect(privateCount).toBeLessThan(93);
    for (const badge of await page.locator('.facility .badge').all()) await expect(badge).toHaveText('Private (fees may apply)');
    // The sample lists no hours: the v8 wording, without the em dash (V3, V8).
    await expect(page.locator('.facility .facility-hours').first()).toHaveText('Hours not listed. Call first.');

    await page.getByRole('group', { name: 'Type' }).first().getByRole('button', { name: 'All' }).click();
    await panel.getByLabel('Region').selectOption({ label: 'Cordillera (CAR)' });
    const provinces = await panel.getByLabel('Province or city').locator('option').allInnerTexts();
    expect(provinces).toContain('Benguet');
    expect(provinces).not.toContain('Quezon City');
    await panel.getByLabel('Search by city, municipality or facility name').fill('baguio');
    await expect(count(page)).toHaveText(/^(\d+ places|1 place)$/);
    for (const address of await page.locator('.facility-address').allInnerTexts()) expect(address).toContain('Baguio');

    await panel.getByRole('button', { name: 'Clear filters' }).click();
    await expect(count(page)).toHaveText('93 places');
    await expect(panel.getByRole('button', { name: 'Clear filters' })).toHaveCount(0);
  });

  test('the X-ray filter says when no X-ray site is confirmed and lists the centers instead', async ({ page }) => {
    await ready(page, '/places?svc=xray');
    await expect(page.getByRole('group', { name: 'Service' }).getByRole('button', { name: 'Chest X-ray' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.info-line').filter({ hasText: 'No confirmed X-ray site near you yet.' })).toBeVisible();
    await expect(count(page)).toHaveText('93 places');
    expect((await rows(page).first().locator('.chip').allInnerTexts()).map((text) => text.trim())).toEqual(['Call to confirm']);
  });

  test('shows the empty state with a solid "Clear filters"', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await ready(page);
    await page.locator('.filters-panel').getByLabel('Search by city, municipality or facility name').fill('zzzz');
    await expect(count(page)).toHaveText('0 places');
    const empty = page.locator('.empty-panel');
    await expect(empty).toContainText('No centers match your search. Try a nearby city, or clear the filters.');
    await empty.getByRole('button', { name: 'Clear filters' }).click();
    await expect(count(page)).toHaveText('93 places');
  });

  test('shows the offline line when the browser is offline', async ({ page }) => {
    await ready(page);
    const line = page.locator('.offline-line');
    await expect(line).toBeHidden();
    await page.context().setOffline(true);
    await expect(line).toBeVisible();
    await expect(line).toHaveText(/You're offline\. Showing the saved list of centers\./);
    await page.context().setOffline(false);
  });

  test('has no sideways scroll at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await ready(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test('comes back to the route with the matched place (Q4)', async ({ page }) => {
    await ready(page, '/places?svc=test&near=Quezon+City&loc=gps');
    await expect(page.locator('#near')).toHaveValue('Quezon City');
    await expect(page.getByRole('link', { name: 'Back to your route' })).toHaveAttribute('href', '/?near=Quezon+City&loc=gps');
    // Your town first (V40): Quezon City's places lead, "In Quezon City", then the others' distances.
    await expect(count(page)).toHaveText(/^\d+ places · your town first$/);
    await expect(page.locator('.facility .badge').first()).toHaveText(/^In Quezon City · (Government \(free TB care\)|Private \(fees may apply\))$/);
    await expect(page.locator('.facility-dist').first()).toHaveText(/^about \d+ km away$/);
    await expect(page.getByRole('switch', { name: 'Sort by distance' })).toHaveAttribute('aria-checked', 'true');
  });
});

test.describe('location', () => {
  test('is asked for only on a tap, also for ?loc=gps links (Q4)', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { asked: number };
      w.asked = 0;
      navigator.geolocation.getCurrentPosition = () => {
        w.asked += 1;
      };
    });
    await ready(page, '/places?loc=gps');
    expect(await page.evaluate(() => (window as unknown as { asked: number }).asked)).toBe(0);
    await expect(page.getByRole('switch')).toHaveCount(0);
  });

  test('granted: sorts by distance, and the switch turns sorting off', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 16.41, longitude: 120.6 });
    await ready(page);
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(page.locator('#near')).toHaveValue('My location');
    const sort = page.getByRole('switch', { name: 'Sort by distance' });
    await expect(sort).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.facility-address').first()).toContainText('Baguio City');
    await sort.click();
    await expect(sort).toHaveAttribute('aria-checked', 'false');
    expect(page.url()).not.toMatch(/16\.4|120\.6/);
  });
});

test.describe('filters sheet (below 1080px)', () => {
  test('opens as a dialog, traps focus, closes with Escape and returns focus', async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await ready(page);
    await expect(page.locator('.filters-panel')).toBeHidden();
    const button = page.getByRole('button', { name: 'Filters', exact: true });
    await button.click();
    const dialog = page.getByRole('dialog', { name: 'Filters' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Filters' })).toBeFocused();
    await expect(dialog.locator('.sheet-count')).toHaveText('93 places');
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden');
    expect(await page.evaluate(() => (document.querySelector('.places') as HTMLElement).inert && (document.querySelector('.site-header') as HTMLElement).inert)).toBe(true);

    // Tab cycles inside the sheet.
    // Safari moves focus to every control with Option+Tab.
    for (let i = 0; i < 12; i++) await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);

    await dialog.getByRole('group', { name: 'Type' }).getByRole('button', { name: 'Government' }).click();
    await expect(dialog.locator('.sheet-count')).not.toHaveText('93 places');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Filters (1)' })).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
    expect(await page.evaluate(() => (document.querySelector('.places') as HTMLElement).inert)).toBe(false);
  });

  test('closes with Done and with a tap on the scrim', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await ready(page);
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    await page.mouse.click(195, 20);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

test.describe('map', () => {
  test('loads only on request, with OpenStreetMap tiles allowed by the CSP (Q5)', async ({ page }) => {
    const tiles: string[] = [];
    page.on('request', (request) => {
      if (request.url().startsWith('https://tile.openstreetmap.org/')) tiles.push(request.url());
    });
    await ready(page);
    expect(tiles).toHaveLength(0);
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Map' }).click();
    await expect(page.locator('.leaflet-container')).toBeVisible();
    await expect(page.locator('.map-status')).toHaveCount(0);
    await expect(page.locator('.map')).toHaveAttribute('data-markers', /^[1-9]\d*$/); // markers drawn (canvas)
    await expect.poll(() => tiles.length).toBeGreaterThan(0);
    await expect(page.locator('.leaflet-control-attribution')).toContainText('OpenStreetMap');
    // No blue tap flash on the map's links, Leaflet's own (step 15.3), where the engine has the property.
    if (await page.evaluate(() => CSS.supports('-webkit-tap-highlight-color', 'transparent'))) {
      const flash = await page.locator('.leaflet-control-zoom-in').evaluate((el) => getComputedStyle(el).getPropertyValue('-webkit-tap-highlight-color'));
      expect(flash).toBe('rgba(0, 0, 0, 0)');
    }
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'List' }).click();
    await expect(page.locator('.leaflet-container')).toHaveCount(0);
  });

  // The map is made anew each time it opens, so its pins have to be drawn each time (22 Dec 2026:
  // from the second opening on, it was an empty grey box).
  test('opened again after the list, it shows its pins again, with no loading line', async ({ page }) => {
    await ready(page);
    const view = page.getByRole('group', { name: 'View' });
    const map = page.locator('.map');
    for (const opening of ['first', 'second', 'third']) {
      if (opening === 'second') {
        await page.evaluate(() => {
          const seen = window as unknown as { loadingLines: number };
          seen.loadingLines = 0;
          new MutationObserver(() => (seen.loadingLines += document.querySelectorAll('.map-status').length)).observe(document.body, { childList: true, subtree: true });
        });
      }
      await view.getByRole('button', { name: 'Map' }).click();
      await expect(map, `the ${opening} opening`).toHaveAttribute('data-markers', '44'); // one pin per town (V40)
      await expect(map, `the ${opening} opening`).toHaveAttribute('data-fit', 'true');
      await view.getByRole('button', { name: 'List' }).click();
      await expect(page.locator('.leaflet-container')).toHaveCount(0);
    }
    expect(await page.evaluate(() => (window as unknown as { loadingLines: number }).loadingLines), 'loading lines after the first opening').toBe(0);
  });

  // The map measures itself again 60 ms after its pins are drawn. "List" pressed before that takes
  // the map away, and the late call threw on a map that was gone. The fixture fails on any error.
  test('closed as soon as its pins are drawn, it leaves no error behind', async ({ page }) => {
    await ready(page);
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const button = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('.places button')].find((el) => el.textContent?.trim() === name)!;
          new MutationObserver((_, watch) => {
            if (!document.querySelector('.map[data-markers]')) return;
            watch.disconnect();
            button('List').click();
            setTimeout(resolve, 300);
          }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-markers'] });
          button('Map').click();
        }),
    );
    await expect(page.locator('.leaflet-container')).toHaveCount(0);
  });

  // Audit O9, V22: on a touch screen Leaflet's one-finger drag is off, so its CSS leaves one
  // finger to the page (touch-action: pan-x pan-y) and two fingers to the map. A mouse drags
  // the map as before. Runs in every project, the phones (@phone) included.
  test('one finger scrolls the page on a touch screen; a mouse still drags the map (audit O9, V22) @phone', async ({ page }, testInfo) => {
    await ready(page);
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Map' }).click();
    const map = page.locator('.leaflet-container');
    await expect(map).toBeVisible();
    const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
    expect(coarse, 'the phone projects are touch screens; the others have a mouse').toBe(['iphone', 'pixel'].includes(testInfo.project.name));
    await expect(map).toHaveClass(/leaflet-touch-zoom/);
    if (coarse) await expect(map).not.toHaveClass(/leaflet-touch-drag/);
    else await expect(map).toHaveClass(/leaflet-touch-drag/);
    const has = await page.evaluate(() => CSS.supports('touch-action', 'pan-x pan-y'));
    if (testInfo.project.name === 'chromium' || testInfo.project.name === 'pixel') expect(has).toBe(true);
    if (has) expect(await map.evaluate((el) => getComputedStyle(el).touchAction)).toBe(coarse ? 'pan-x pan-y' : 'none');
  });

  // V22 restates Leaflet's hover looks behind the hover gate (places.css): with a mouse and a
  // keyboard they look as before. (A click hands focus back to the map, Leaflet's own
  // _refocusOnMap, so it never left grey behind.)
  test("Leaflet's zoom buttons still turn grey under a mouse and for a keyboard, and a click leaves no grey (V22)", async ({ page }) => {
    await ready(page);
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Map' }).click();
    const zoomIn = page.locator('.leaflet-control-zoom-in');
    await expect(page.locator('.map')).toHaveAttribute('data-markers', '44'); // one pin per town (V40)
    const white = 'rgb(255, 255, 255)';
    const grey = 'rgb(244, 244, 244)'; // Leaflet's #f4f4f4
    await expect(zoomIn).toHaveCSS('background-color', white);
    const box = (await zoomIn.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(zoomIn, 'under the mouse').toHaveCSS('background-color', grey);
    await page.mouse.move(5, 5);
    await expect(zoomIn, 'the mouse gone').toHaveCSS('background-color', white);
    // A click zooms in, and Chromium focuses the link: no grey once the mouse has gone.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.locator('.map')).not.toHaveAttribute('data-moving');
    await page.mouse.move(5, 5);
    await expect(zoomIn, 'clicked, the mouse gone').toHaveCSS('background-color', white);
    // Keyboard focus keeps Leaflet's grey, with the ring (dark.spec.ts).
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Map' }).focus();
    await page.keyboard.press('Tab');
    await zoomIn.focus();
    expect(await zoomIn.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
    await expect(zoomIn, 'keyboard focus').toHaveCSS('background-color', grey);
  });

  test.describe(() => {
    test.use({ expectedErrors: [/leaflet|net::ERR_FAILED|Failed to load resource/] });
    test('recovers from a failed load with "Try again"', async ({ page }) => {
      await ready(page);
      await page.route('**/_astro/leaflet*', (route) => route.abort()); // its script and its stylesheet
      await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Map' }).click();
      await expect(page.locator('.map-status')).toContainText('The map could not be loaded. Check your connection and try again.');
      await page.unroute('**/_astro/leaflet*');
      await page.locator('.map-status').getByRole('button', { name: 'Try again' }).click();
      await expect(page.locator('.leaflet-container')).toBeVisible();
      await expect(page.locator('.leaflet-container')).toBeFocused(); // B8
      await expect(page.locator('.leaflet-map-pane')).toHaveCSS('position', 'absolute'); // the stylesheet came too
    });
  });
});

test.describe('map on a touch screen (audit O9, V22)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', "Chromium only: the swipes go through CDP's Input.dispatchTouchEvent, which WebKit lacks. On an iPhone, one finger scrolling past the map stays a device check.");

  test('one finger on the map scrolls the page and leaves the map where it was; a tap leaves no grey', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    /** One finger from (x, y) straight up by `dy`, in steps, as a scroll goes. */
    async function swipeUp(x: number, y: number, dy: number) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
      for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - (dy * i) / 8, id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    const scrolled = () => page.evaluate(() => Math.round(scrollY));
    /** Waits until the page has stopped scrolling (a swipe can end in a fling). */
    async function settle() {
      let last = -1;
      await expect.poll(async () => last === (last = await scrolled()), { intervals: [250] }).toBe(true);
    }
    await ready(page);
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Map' }).click();
    const frame = page.locator('.map');
    await expect(frame).toHaveAttribute('data-markers', '44');
    await expect(frame).not.toHaveAttribute('data-moving');

    // The control: a swipe on the page's heading scrolls the page, so these swipes can show it.
    await page.evaluate(() => scrollTo(0, 0));
    await settle();
    const h1 = (await page.locator('h1').boundingBox())!;
    await swipeUp(h1.x + h1.width / 2, h1.y + h1.height / 2, 120);
    await expect.poll(scrolled, 'a swipe on the heading').toBeGreaterThan(30);
    await settle();

    // The map's top 120px down the screen.
    await page.evaluate(() => scrollBy(0, document.querySelector('.map')!.getBoundingClientRect().top - 120));
    await settle();

    // A tap on Zoom in zooms.
    const zoomIn = page.locator('.leaflet-control-zoom-in');
    await zoomIn.tap();
    await expect(frame).not.toHaveAttribute('data-moving');
    await expect(zoomIn).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    // On a phone a tap can leave :hover, and on Android :focus, on what it touched; this
    // emulation leaves neither, so DevTools' forced state stands in. Leaflet's hover and focus
    // looks (grey, underline, darker grey) must not show (V22). A popup's close button is added
    // as Leaflet builds it, as a marker's tap would open one. The control, a link with no href
    // in the zoom bar, has Leaflet's look and not places.css's, so it must turn grey: the
    // forced state does reach the cascade here.
    await page.evaluate(() => {
      const control = document.createElement('a');
      control.className = 'forced-control';
      control.textContent = '?';
      document.querySelector('.leaflet-bar')!.append(control);
      const popup = document.createElement('div');
      popup.className = 'leaflet-popup';
      popup.innerHTML = '<a class="leaflet-popup-close-button" role="button" href="#close">×</a>';
      document.querySelector('.leaflet-container')!.append(popup);
    });
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument');
    for (const [selector, property, shown] of [
      ['.leaflet-bar .forced-control', 'background-color', 'rgb(244, 244, 244)'],
      ['.leaflet-control-zoom-in', 'background-color', 'rgb(255, 255, 255)'],
      ['.leaflet-control-attribution a', 'text-decoration-line', 'none'],
      ['.leaflet-popup-close-button', 'color', 'rgb(117, 117, 117)'],
    ] as const) {
      const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover', 'focus'] });
      expect(await page.locator(selector).first().evaluate((el) => el.matches(':hover') && el.matches(':focus')), `${selector}: forced`).toBe(true);
      await expect(page.locator(selector).first(), `${selector}, hovered and focused`).toHaveCSS(property, shown);
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
    }
    await page.evaluate(() => document.querySelectorAll('.forced-control, .leaflet-container .leaflet-popup').forEach((el) => el.remove()));

    // One finger on the map scrolls the page, and the map doesn't move.
    const pane = page.locator('.leaflet-map-pane');
    const before = { y: await scrolled(), pane: await pane.evaluate((el) => el.style.transform) };
    const box = (await frame.boundingBox())!;
    await swipeUp(box.x + box.width / 2, box.y + 260, 150);
    await expect.poll(scrolled, 'a swipe on the map').toBeGreaterThan(before.y + 50);
    await settle();
    expect(await pane.evaluate((el) => el.style.transform), 'the map pane').toBe(before.pane);
    await context.close();
  });
});

test.describe('language', () => {
  test('switches in place, keeping the filters', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await ready(page, '/places?svc=meds');
    await page.evaluate(() => ((window as unknown as { stayed: boolean }).stayed = true));
    await page.locator('.site-header [data-lang-link="fil"]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fil');
    expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
    expect(new URL(page.url()).pathname).toBe('/fil/places');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hanapin ang gamutan malapit sa iyo');
    await expect(page.getByRole('group', { name: 'Serbisyo' }).getByRole('button', { name: 'Libreng gamot' })).toHaveAttribute('aria-pressed', 'true');
    await expect(count(page)).toHaveText('93 lugar');
    for (const link of await page.locator('.facility-name a').all()) expect(await link.getAttribute('href')).toMatch(/^\/fil\/place\//);
  });
});

test.describe('map layers (audit B4)', () => {
  test('stay under the tab bar and the Filters sheet', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ready(page);
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Map' }).click();
    await expect(page.locator('.leaflet-container')).toBeVisible();
    // Scroll so the map runs under the tab bar.
    const tab = page.locator('.tab-bar a').first();
    const tabBox = (await tab.boundingBox())!;
    await page.evaluate((y) => {
      const map = document.querySelector('.map-frame')!.getBoundingClientRect();
      scrollBy(0, map.bottom - y - 20);
    }, tabBox.y + tabBox.height);
    const center = (await tab.boundingBox())!;
    const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('.tab-bar a') !== null, { x: center.x + center.width / 2, y: center.y + center.height / 2 });
    expect(hit).toBe(true);

    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Filters' });
    await expect(sheet).toBeVisible();
    // Polled: the sheet slides in.
    await expect.poll(async () => {
      const s = (await sheet.boundingBox())!;
      return page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('[role="dialog"]'), { x: s.x + s.width / 2, y: s.y + 40 });
    }).toBe(true);
  });
});

test.describe('map markers (audit B7)', () => {
  // Any build: on the 2,100-row synthetic one (npm run build:synthetic) this is what proves
  // the old 800-marker cap is gone. Draw and filter times are recorded as annotations.
  test("every located center's town gets one pin, with its popup built on demand (V40)", async ({ page }) => {
    await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG_1X1 }));
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/places');
    const file = await page.evaluate(async () => (await (await fetch('/data/facilities.json')).json()) as { facilities: { lat: unknown; lng: unknown; town_code?: string }[] });
    // The heading counts every row; the map, the towns of those with a location (B76, V40). A
    // row with no town (synthetic) is pinned at its own point.
    const located = new Set(file.facilities.filter((r) => typeof r.lat === 'number').map((r) => r.town_code || `${r.lat},${r.lng}`)).size;
    await expect(count(page)).toHaveText(`${file.facilities.length.toLocaleString('en-US')} places`);
    let t = Date.now();
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Map' }).click();
    await expect(page.locator('.map')).toHaveAttribute('data-markers', String(located));
    test.info().annotations.push({ type: 'timing', description: `${located} markers drawn ${Date.now() - t} ms after Map` });
    await expect(page.locator('.leaflet-overlay-pane canvas')).toHaveCount(1); // canvas, not one path per marker
    await expect(page.locator('.leaflet-popup')).toHaveCount(0);
    // A zoom in and out at the fitted view (the whole country, on the full list) redraws every pin:
    // from the button to the move's end, animation included, timed in the page.
    await expect(page.locator('.map')).not.toHaveAttribute('data-moving');
    for (const button of ['in', 'out']) {
      const ms = await page.evaluate(
        (button) =>
          new Promise<number>((resolve) => {
            const box = document.querySelector<HTMLElement>('.map')!;
            const start = performance.now();
            let moved = false;
            // A record with no old value is the move starting, even when it ends in the same task.
            new MutationObserver((records, observer) => {
              if (records.some((record) => record.oldValue === null)) moved = true;
              if (moved && !box.dataset.moving) {
                observer.disconnect();
                resolve(Math.round(performance.now() - start));
              }
            }).observe(box, { attributeFilter: ['data-moving'], attributeOldValue: true });
            document.querySelector<HTMLElement>(`.leaflet-control-zoom-${button}`)!.click();
          }),
        button,
      );
      test.info().annotations.push({ type: 'timing', description: `zoom ${button}: ${located} pins redrawn, ${ms} ms from the tap to the move's end` });
    }
    t = Date.now();
    await page.locator('#panel-q').fill('Bangued');
    await expect(page.locator('.map')).not.toHaveAttribute('data-markers', String(located));
    test.info().annotations.push({ type: 'timing', description: `filter redrawn ${Date.now() - t} ms after the tap (${await page.locator('.map').getAttribute('data-markers')} markers)` });
  });

  /** Opaque canvas pixels near `rgb` within `radius` CSS px of the page point (x, y), or anywhere. */
  const pixels = (page: Page, rgb: number[], at?: { x: number; y: number; radius: number }) =>
    page.locator('.leaflet-overlay-pane canvas').evaluate(
      (c: HTMLCanvasElement, { rgb, at }) => {
        const rect = c.getBoundingClientRect();
        const scale = c.width / rect.width;
        const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] <= 200 || rgb.some((v, k) => Math.abs(data[i + k] - v) > 3)) continue;
          if (at) {
            const px = ((i / 4) % c.width) / scale + rect.left;
            const py = Math.floor(i / 4 / c.width) / scale + rect.top;
            if (Math.hypot(px - at.x, py - at.y) > at.radius) continue;
          }
          n++;
        }
        return n;
      },
      { rgb, at },
    );
  const TEAL = [15, 107, 104];
  const WHITE = [255, 255, 255];

  /** Narrows the list to one town with the search; its pin then sits at the middle of the map. */
  async function oneTown(page: Page, q: string) {
    if (await page.locator('#panel-q').isVisible()) await page.locator('#panel-q').fill(q);
    else {
      // Below 1080px the search is in the Filters sheet.
      await page.getByRole('button', { name: 'Filters', exact: true }).click();
      await page.locator('#sheet-q').fill(q);
      await page.getByRole('button', { name: 'Done' }).click();
      await expect(page.getByRole('dialog', { name: 'Filters' })).toBeHidden();
    }
    const map = page.locator('.map');
    await expect(map).toHaveAttribute('data-markers', '1');
    await expect(map).not.toHaveAttribute('data-moving');
    // In sight, for a tap: on a phone the map's middle starts below the screen.
    await page.locator('.leaflet-container').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const box = (await page.locator('.leaflet-container').boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  // On the phones (@phone) too, with a finger: their own screen, and taps instead of clicks.
  test("a tap within 22 px of a pin's centre opens its town's places as links, even the smallest pin (V40) @phone", async ({ page }, testInfo) => {
    const phone = ['iphone', 'pixel'].includes(testInfo.project.name);
    await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG_1X1 }));
    if (!phone) await page.setViewportSize({ width: 1280, height: 900 });
    const tap = (x: number, y: number) => (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    await ready(page);
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Map' }).click();
    await expect(page.locator('.map')).toHaveAttribute('data-markers', '44');
    // Bangued: one place, the smallest pin (4.9 px). Teal at its centre, no count in it.
    const pin = await oneTown(page, 'Bangued');
    expect(await pixels(page, TEAL, { ...pin, radius: 3 })).toBeGreaterThan(0);
    expect(await pixels(page, WHITE, { ...pin, radius: 3 })).toBe(0);
    // 26 px off the centre is out of reach; 21 px is in: a 44 px tap area.
    await tap(pin.x + 26, pin.y);
    await expect(page.locator('.leaflet-popup')).toHaveCount(0);
    await tap(pin.x + 21, pin.y);
    const links = page.locator('.leaflet-popup-content .map-popup-list a.map-popup-name');
    await expect(links).toHaveText(['Bangued Rural Health Unit']);
    await expect(links).toHaveAttribute('href', '/place/bangued-rural-health-unit-abra');
  });

  test('a town with 10 places or more shows its count inside its pin, and its popup lists them all (V40)', async ({ page }) => {
    await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG_1X1 }));
    await page.setViewportSize({ width: 1280, height: 900 });
    await ready(page);
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Map' }).click();
    await expect(page.locator('.map')).toHaveAttribute('data-markers', '44');
    // Quezon City: 11 places, a 9.3 px pin with "11" in white inside its outline.
    const pin = await oneTown(page, 'Quezon City');
    expect(await pixels(page, WHITE, { ...pin, radius: 6 })).toBeGreaterThan(5);
    await page.mouse.click(pin.x, pin.y);
    await expect(page.locator('.leaflet-popup-content .map-popup-list a')).toHaveCount(11);
  });

  test("the person's own dot shows after Use my location, not for a typed place (V40)", async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 16.41, longitude: 120.6 });
    await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG_1X1 }));
    await page.setViewportSize({ width: 1280, height: 900 });
    await ready(page);
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Map' }).click();
    await expect(page.locator('.map')).toHaveAttribute('data-markers', '44');
    const BLUE = [10, 108, 214];
    expect(await pixels(page, BLUE)).toBe(0);
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(page.locator('#near')).toHaveValue('My location');
    await expect.poll(() => pixels(page, BLUE)).toBeGreaterThan(50);
    await page.locator('#near').fill('Baguio');
    await expect.poll(() => pixels(page, BLUE)).toBe(0);
  });
});

test.describe('focus after updates (audit B8)', () => {
  test('"Show more" moves focus to the first new row, every time', async ({ page }) => {
    await ready(page);
    for (let shown = 20; shown < 93; shown += 20) {
      await expect(rows(page)).toHaveCount(shown);
      await page.getByRole('button', { name: /^Show more centers/ }).click();
      await expect(rows(page).nth(shown).locator('a').first()).toBeFocused();
    }
    await expect(rows(page)).toHaveCount(93);
  });

  test.describe(() => {
    test.use({ expectedErrors: [/status of 503/] });

    test('"Try again" on the list lands on the count', async ({ page }) => {
      await page.route('**/data/facilities.json', (route) => route.fulfill({ status: 503, body: '' }));
      await page.goto('/places');
      await expect(page.locator('.results-error')).toBeVisible();
      await page.unroute('**/data/facilities.json');
      await page.locator('.results-error').getByRole('button', { name: 'Try again' }).click();
      await expect(count(page)).toHaveText('93 places');
      await expect(count(page)).toBeFocused();
    });
  });
});

test.describe('location (audit B9)', () => {
  test('denied: says so in a status the field points to, and returns focus to the field', async ({ page }) => {
    await ready(page);
    const field = page.locator('#near');
    const msg = page.locator('#near-msg');
    await expect(msg).toBeAttached(); // mounted before anything is said
    await expect(msg).toHaveText('');
    await expect(field).toHaveAttribute('aria-describedby', 'near-msg');
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(msg).toHaveText('No problem. Type your barangay or city instead.');
    await expect(msg).toHaveAttribute('role', 'status');
    await expect(field).toBeFocused();
  });
});

test.describe('map motion (audit B12)', () => {
  test('a refit made while the last one would still be animating lands: the map ends showing every marker (B70)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await ready(page);
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Map' }).click();
    const map = page.locator('.map');
    await expect(map).toHaveAttribute('data-markers', '44');
    await expect(map).not.toHaveAttribute('data-moving');
    // Cordillera (8 places in 7 towns), then every region 50 ms later. The two fits are under Leaflet's 4-level
    // zoom animation threshold, so an animated first fit would still be running (250 ms) and
    // Leaflet would drop the second. Resolves once the second fit has been asked for.
    await page.locator('#panel-region').evaluate(
      (select: HTMLSelectElement) =>
        new Promise<void>((resolve) => {
          const box = document.querySelector<HTMLElement>('.map')!;
          const seen: string[] = [];
          new MutationObserver((_, observer) => {
            seen.push(box.dataset.markers ?? '');
            if (seen.includes('7') && box.dataset.markers === '44') {
              observer.disconnect();
              resolve();
            }
          }).observe(box, { attributeFilter: ['data-markers'] });
          const pick = (value: string) => {
            select.value = value;
            select.dispatchEvent(new Event('change', { bubbles: true }));
          };
          pick([...select.options].find((o) => o.text.startsWith('Cordillera'))!.value);
          setTimeout(() => pick(''), 50);
        }),
    );
    await expect(map).not.toHaveAttribute('data-moving');
    await expect(map).toHaveAttribute('data-fit', 'true');
  });

  test('with reduced motion: no fade or zoom animation, and refits land at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ready(page);
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Map' }).click();
    const map = page.locator('.leaflet-container');
    await expect(map).toBeVisible();
    await expect(map).not.toHaveClass(/leaflet-fade-anim/);
    await expect(map).not.toHaveClass(/leaflet-zoom-anim/);
    // Narrow, then broaden quickly: the map refits each time, with nothing left animating.
    const search = page.getByRole('searchbox').or(page.locator('#near'));
    await search.first().fill('Baguio');
    await search.first().fill('');
    await expect(page.locator('.map')).toHaveAttribute('data-markers', '44');
    await expect(page.locator('.leaflet-zoom-anim, .leaflet-pan-anim')).toHaveCount(0);
  });
});

test.describe('system Back (audit B15)', () => {
  test('a CloseWatcher lives only while the sheet is open, and Back closes it keeping the filters', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'CloseWatcher is Chromium only');
    await page.addInitScript(() => {
      const Native = (window as unknown as { CloseWatcher: new () => { destroy(): void; requestClose(): void } }).CloseWatcher;
      const live = new Set<{ destroy(): void; requestClose(): void }>();
      (window as unknown as { watchers: typeof live }).watchers = live;
      (window as unknown as { CloseWatcher: unknown }).CloseWatcher = class extends Native {
        constructor() {
          super();
          live.add(this);
        }
        destroy() {
          live.delete(this);
          super.destroy();
        }
      };
    });
    await page.setViewportSize({ width: 390, height: 800 });
    await ready(page);
    const live = () => page.evaluate(() => (window as unknown as { watchers: Set<unknown> }).watchers.size);
    expect(await live()).toBe(0);
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Filters' });
    await expect(dialog).toBeVisible();
    await expect.poll(live).toBe(1); // created by the sheet's open effect, after paint
    await dialog.getByRole('combobox', { name: 'Region' }).selectOption({ index: 1 });
    // What the system Back does to a CloseWatcher.
    await page.evaluate(() => [...(window as unknown as { watchers: Set<{ requestClose(): void }> }).watchers][0].requestClose());
    await expect(dialog).toHaveCount(0);
    await expect.poll(live).toBe(0);
    await expect(page).toHaveURL(/\/places/);
    await expect(page.getByRole('button', { name: /^Filters/ })).toContainText('1');
  });
});

test.describe('sheet drag (audit B30)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', "Chromium only: the drags go through CDP's Input.dispatchTouchEvent, which WebKit lacks. The iphone project closes the sheet with Done instead, and the swipe on an iPhone stays a runtime check (B30).");

  /** A phone with the Filters sheet open; `touch` sends raw touch events; `at` is the grabber. */
  async function openSheet(browser: Browser) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', points: { x: number; y: number; id: number }[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    await page.goto('/places');
    await expect(page.locator('.places-toolbar h2')).toHaveText('93 places');
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    await expect(page.locator('.sheet.is-shown')).toBeVisible();
    await page.waitForTimeout(300);
    const g = (await page.locator('.sheet-grab').boundingBox())!;
    return { context, page, touch, sheet: page.locator('.sheet'), at: { x: g.x + g.width / 2, y: g.y + 12 } };
  }

  test('a cancelled touch goes back to rest and never closes', async ({ browser }) => {
    const { context, page, touch, sheet, at } = await openSheet(browser);
    await touch('touchStart', [{ ...at, id: 1 }]);
    await touch('touchMove', [{ x: at.x, y: at.y + 50, id: 1 }]);
    await expect(sheet).toHaveClass(/is-dragging/);
    await touch('touchCancel', []);
    await expect(sheet).not.toHaveClass(/is-dragging/);
    expect(await sheet.getAttribute('style')).toBeFalsy();
    await expect(page.locator('.sheet.is-shown')).toBeVisible();
    await context.close();
  });

  test('a second finger on the grab strip causes no jump', async ({ browser }) => {
    const { context, page, sheet, at } = await openSheet(browser);
    // Touch events dispatched on the strip itself: Chrome's touch emulation never fires a
    // touchstart for a second finger, so the identifier guard is only reachable this way.
    await page.evaluate(({ x, y }) => {
      const grab = document.querySelector('.sheet-grab')!;
      const finger = (id: number, cx: number, cy: number) => new Touch({ identifier: id, target: grab, clientX: cx, clientY: cy });
      const fire = (type: string, touches: Touch[], changed: Touch[]) =>
        grab.dispatchEvent(new TouchEvent(type, { touches, targetTouches: touches, changedTouches: changed, bubbles: true, cancelable: true }));
      const one = finger(1, x, y);
      fire('touchstart', [one], [one]);
      const moved = finger(1, x, y + 30);
      fire('touchmove', [moved], [moved]);
      const two = finger(2, x + 60, y); // the second finger, on the strip
      fire('touchstart', [moved, two], [two]);
      const further = finger(1, x, y + 40);
      fire('touchmove', [further, two], [further]);
    }, at);
    // The sheet follows the first finger to 40px, not 10px from a restart at the second touch.
    await expect(sheet).toHaveAttribute('style', /translateY\(40px\)/);
    await expect(page.locator('.sheet.is-shown')).toBeVisible();
    await context.close();
  });

  test('a release past 90px starts the slide-out at once', async ({ browser }) => {
    const { context, page, touch, at } = await openSheet(browser);
    await touch('touchStart', [{ ...at, id: 1 }]);
    await touch('touchMove', [{ x: at.x, y: at.y + 120, id: 1 }]);
    await touch('touchEnd', []);
    await expect(page.locator('.sheet.is-shown')).toHaveCount(0, { timeout: 100 });
    await expect(page.locator('.sheet[style*="translateY"]')).toHaveCount(0, { timeout: 100 });
    await context.close();
  });

  // Step 15.5 (apple-motion): the release counts where the swipe would come to rest.
  test('a pull that rests short, or turns back up past 90px, stays open; a quick flick closes', async ({ browser }) => {
    const { context, page, touch, sheet, at } = await openSheet(browser);
    const open = page.locator('.sheet.is-shown');
    const to = (dy: number) => touch('touchMove', [{ x: at.x, y: at.y + dy, id: 1 }]);

    // Slowly to 60px, then still before lifting: back to rest.
    await touch('touchStart', [{ ...at, id: 1 }]);
    for (const dy of [10, 20, 30, 40, 50, 60]) {
      await to(dy);
      await page.waitForTimeout(30);
    }
    await page.waitForTimeout(250);
    await touch('touchEnd', []);
    await expect(sheet).not.toHaveClass(/is-dragging/);
    await expect(open).toBeVisible();

    // To 150px, a pause, then thrown back up to 100px: still past 90, but on its way back.
    await touch('touchStart', [{ ...at, id: 1 }]);
    await to(150);
    await page.waitForTimeout(200);
    await to(125);
    await page.waitForTimeout(16); // a frame apart, so the two moves have a speed
    await to(100);
    await touch('touchEnd', []);
    await expect(sheet).not.toHaveClass(/is-dragging/);
    await expect(open).toBeVisible();

    // A short, quick flick, 40px: closes.
    await page.waitForTimeout(300);
    await touch('touchStart', [{ ...at, id: 1 }]);
    await to(15);
    await page.waitForTimeout(16);
    await to(40);
    await touch('touchEnd', []);
    await expect(open).toHaveCount(0);
    await context.close();
  });
});

test.describe('place field keyboard (audit B31)', () => {
  test('no autocorrect or spellcheck; Enter is "done" on Places and closes the keyboard', async ({ page }) => {
    await ready(page);
    const near = page.locator('#near');
    await expect(near).toHaveAttribute('autocorrect', 'off');
    await expect(near).toHaveAttribute('spellcheck', 'false');
    await expect(near).toHaveAttribute('enterkeyhint', 'done');
    await near.fill('Baguio');
    await near.press('Enter');
    await expect(near).not.toBeFocused();
  });

  test("an IME's Enter (keyCode 229) keeps the field and its keyboard (B54)", async ({ page }) => {
    await ready(page);
    const near = page.locator('#near');
    await near.focus();
    await near.evaluate((el) => {
      const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      Object.defineProperty(event, 'keyCode', { value: 229 });
      el.dispatchEvent(event);
    });
    await expect(near).toBeFocused();
  });

  test('Enter is "go" on Home', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#from')).toHaveAttribute('enterkeyhint', 'go');
    await expect(page.locator('#from')).toHaveAttribute('autocorrect', 'off');
  });
});

test('long press: no selection on tabs, segments and the switch; content stays selectable (audit B32)', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page);
  await page.getByRole('button', { name: 'Use my location' }).click();
  const select = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).userSelect);
  for (const control of ['.tab-bar a', '.segmented button', '.switch']) expect(await select(control), control).toBe('none');
  for (const content of ['.footnotes p', '.facility-name a', 'main h1']) expect(await select(content), content).not.toBe('none');
});

test('a map popup keeps its colours, not Leaflet\'s link blue (audit B36)', async ({ page }) => {
  await ready(page);
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Map' }).click();
  await expect(page.locator('.map')).toHaveAttribute('data-markers', '44');
  // A popup's content as placesMap.ts builds it, inside the map, where Leaflet's
  // `.leaflet-container a` applies: a town's places by name (V40).
  await page.evaluate(() => {
    const box = document.createElement('div');
    box.className = 'leaflet-popup-content';
    box.innerHTML = '<ul class="map-popup-list"><li><a class="map-popup-name" href="#">Name</a></li></ul>';
    document.querySelector('.leaflet-container')!.append(box);
  });
  await expect(page.locator('.leaflet-popup-content .map-popup-name')).toHaveCSS('color', 'rgb(11, 85, 82)'); // calm (V38)
  await expect(page.locator('.leaflet-popup-content .map-popup-list')).toHaveCSS('color', 'rgb(29, 29, 31)');
});

test.describe('while the list loads (audit B66; step 17)', () => {
  // The loading results keep a screen's height with the loading line at the top, and the
  // footnotes wait at the bottom of that height, below the first screen, so the arriving rows
  // move nothing in it. After step 16's shorter intro the footnotes sat in the first screen under
  // the loading line, and the rows pushed them down: Lighthouse's CLS on a phone went from 0.031
  // to 0.084 (/places) and from 0 to 0.082 (/fil/places).
  for (const path of ['/places', '/fil/places']) {
    for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
      test(`${path} at ${size.width}px: the footnotes come after the loading block, below the first screen, and the rows move nothing in it`, async ({ page }) => {
        await page.setViewportSize(size);
        let release!: () => void;
        const held = new Promise<void>((resolve) => (release = resolve));
        await page.route('**/data/facilities.json', async (route) => {
          await held;
          await route.continue();
        });
        await page.goto(path);
        await expect(page.locator('.results-status')).toBeVisible();
        // Layout shifts from here on, where the browser reports them (Chromium).
        await page.evaluate(() => {
          const w = window as unknown as { shift_: number | null };
          w.shift_ = null;
          if (!PerformanceObserver.supportedEntryTypes.includes('layout-shift')) return;
          w.shift_ = 0;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!entry.hadRecentInput) w.shift_! += entry.value;
          }).observe({ type: 'layout-shift' });
        });
        const boxes = () =>
          page.evaluate(() => {
            const top = (selector: string) => Math.round(document.querySelector(selector)!.getBoundingClientRect().top);
            return { h1: top('main h1'), search: top('.places-search'), toolbar: top('.places-toolbar'), footnotes: top('.footnotes'), footer: top('.site-footer') };
          });
        const loading = await boxes();
        const status = (await page.locator('.results-status').boundingBox())!;
        expect(loading.footnotes).toBeGreaterThan(status.y + status.height);
        expect(loading.footnotes).toBeGreaterThanOrEqual(size.height);
        expect(loading.footer).toBeGreaterThanOrEqual(size.height);

        release();
        await expect(page.locator('.places-results .facility').first()).toBeVisible();
        const loaded = await boxes();
        expect([loaded.h1, loaded.search, loaded.toolbar]).toEqual([loading.h1, loading.search, loading.toolbar]);
        const list = (await page.locator('.places-results ul.group').boundingBox())!;
        expect(loaded.footnotes).toBeGreaterThan(list.y + list.height);
        const shift = await page.evaluate(() => (window as unknown as { shift_: number | null }).shift_);
        if (shift !== null) expect(shift).toBeLessThan(0.001);
      });
    }
  }
});
