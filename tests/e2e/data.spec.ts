// Step 9: the Data page (PLAN §5): the dot story, the charts and TB in numbers.
import type { Page } from '@playwright/test';
import { about } from '../../src/content/about.ts';
import { fill } from '../../src/content/types.ts';
import { formatDate, WHO_ACCESSED, WHO_REPORT_YEAR } from '../../src/lib/dates.ts';
import { LIST_DATE } from '../../src/lib/list-date.ts';
import { expect, test } from './fixtures.ts';
import { scrollSettled } from './helpers.ts';
import { chartsSettled } from './probes.ts';

/**
 * Scrolls to a chart panel and waits for the charts island to hydrate: it loads when
 * scrolled into view (client:visible), and the panels sit below the dot story.
 */
async function panel(page: Page, id: string) {
  const section = page.locator(`#${id}`);
  await section.scrollIntoViewIfNeeded();
  await expect(page.locator('astro-island:has(section.panel)')).not.toHaveAttribute('ssr');
  return section;
}

test.describe('Data', () => {
  test("the methods end with About's two source lines, in both languages (V41)", async ({ page }) => {
    for (const lang of ['en', 'fil'] as const) {
      await page.goto(lang === 'en' ? '/data' : '/fil/data');
      const items = await page.locator('#methods ul > li').allTextContents();
      expect(items).toHaveLength(8);
      expect(items.slice(-2)).toEqual([
        fill(about.srcWho[lang], { year: WHO_REPORT_YEAR, date: formatDate(WHO_ACCESSED, lang) }),
        fill(about.srcClinics[lang], { listDate: formatDate(LIST_DATE, lang) }),
      ]);
    }
  });

  test('twenty chart panels, each with a labelled chart and a table on request', async ({ page }) => {
    await page.goto('/data');
    const panels = page.locator('section.panel');
    await expect(panels).toHaveCount(20);
    for (const id of ['d1', 'd5', 'd14', 'd20']) await expect(page.locator(`#${id} h2`)).not.toBeEmpty();
    for (const svg of await page.locator('.chart svg').all()) await expect(svg).toHaveAttribute('aria-label', /.+/);
    const d1 = await panel(page, 'd1');
    const button = d1.getByRole('button', { name: 'View as table' });
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await button.click();
    await expect(d1.getByRole('button', { name: 'Hide table' })).toHaveAttribute('aria-expanded', 'true');
    const table = d1.getByRole('table').first();
    await expect(table.getByRole('columnheader').first()).toHaveText('Year');
    expect(await table.getByRole('row').count()).toBeGreaterThan(10);
  });

  test('says it without em dashes (V8): beats 2 and 4, the cost caption, and an en dash in an empty cell', async ({ page }) => {
    await page.goto('/data');
    await expect(page.locator('.story-big')).toHaveText("That's about 2,000 people every day, more than one every minute.");
    await expect(page.getByRole('heading', { name: 'TB took about 37,000 lives, nearly 100 every day.' })).toHaveCount(1);
    const d12 = await panel(page, 'd12');
    await expect(d12).toContainText('Catastrophic costs: total TB costs (medical, non-medical and lost income, net of assistance) above 20% of yearly household income.');
    const d3 = await panel(page, 'd3');
    await d3.getByRole('button', { name: 'View as table' }).click();
    // 2026 has January only so far: February's cell is empty.
    const row2026 = d3.getByRole('table').first().getByRole('row').last();
    await expect(row2026.getByRole('cell').first()).toHaveText(/^2026/);
    await expect(row2026.getByRole('cell').nth(2)).toHaveText('–');
    await expect(page.locator('main')).not.toContainText('—');
  });

  test('charts are laid out at the panel width, so labels keep their size', async ({ page }) => {
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/data');
      const svg = page.locator('#d1 .chart svg').first();
      await svg.scrollIntoViewIfNeeded();
      await expect.poll(async () => {
        const [vbWidth, rendered] = await svg.evaluate((el) => [Number(el.getAttribute('viewBox')!.split(' ')[2]), el.getBoundingClientRect().width]);
        return Math.abs(vbWidth - rendered);
      }).toBeLessThanOrEqual(1);
    }
  });

  test('d5 switches between estimated and notified cases', async ({ page }) => {
    await page.goto('/data');
    const d5 = await panel(page, 'd5');
    const toggle = d5.locator('.panel-toggle button');
    await expect(toggle.first()).toHaveAttribute('aria-pressed', 'true');
    const before = await d5.locator('.chart svg').first().innerHTML();
    await toggle.nth(1).click();
    await expect(toggle.nth(1)).toHaveAttribute('aria-pressed', 'true');
    expect(await d5.locator('.chart svg').first().innerHTML()).not.toBe(before);
  });

  test('TB in numbers: all 44 claims, a topic picker, and deep links that focus the row', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/data#claim-burden-cases');
    await expect(page.locator('[id^="claim-"]')).toHaveCount(44);
    await expect(page.locator('#claim-burden-cases')).toBeFocused();
    await page.getByRole('group', { name: 'Topic' }).getByRole('button', { name: 'Funding' }).click();
    await expect(page.locator('.numbers-group:visible')).toHaveCount(1);
    await expect(page.locator('.numbers-group:visible h3')).toHaveText('Funding');
    await page.setViewportSize({ width: 390, height: 800 });
    await page.locator('#topic').selectOption('all');
    await expect(page.locator('.numbers-group:visible')).toHaveCount(11);
  });

  test("every claim Learn links to exists here, in both languages", async ({ page }) => {
    for (const [learn, data] of [
      ['/learn', '/data'],
      ['/fil/learn', '/fil/data'],
    ] as const) {
      await page.goto(learn);
      const ids = (await page.locator('.claim-more').evaluateAll((els) => els.map((el) => el.getAttribute('href')!.split('#')[1])));
      await page.goto(data);
      for (const id of ids) await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });

  test('"Back to top" goes to the charts intro, below the dot story', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/data');
    await page.locator('#d3').scrollIntoViewIfNeeded();
    await page.locator('#d3').getByRole('link', { name: 'Back to top' }).click();
    await expect(page.locator('#top')).toBeFocused();
    await expect.poll(() => page.locator('#top').evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBe(80);
  });

  test('has no sideways scroll at 320px; wide tables scroll inside their region', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/fil/data');
    await (await panel(page, 'd4')).getByRole('button', { name: 'Ipakita bilang talaan' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
});

test.describe('Dot story', () => {
  test("its opening line, Data's title, is design v3's medium display (DotStory.dc.html:31): Atkinson 500 in --title (V38), 40px at 320px and 68px at 1440px", async ({ page }) => {
    for (const [width, size] of [[320, 40], [1440, 68]] as const) {
      for (const path of ['/data', '/fil/data']) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        const h1 = page.locator('#beat-1 h1');
        await expect(h1).toHaveCSS('font-size', `${size}px`);
        await expect(h1).toHaveCSS('font-weight', '500');
        await expect(h1).toHaveCSS('color', 'rgb(29, 29, 31)'); // --title (V38)
        // Line height 1.02 (WebKit reports 40.799999px).
        expect(await h1.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight))).toBeCloseTo(size * 1.02, 2);
      }
    }
  });

  const canvas = (page: Page) => page.locator('#story canvas');
  const legend = (page: Page) => page.locator('.story-legend > span');

  /** Scrolls a beat's text to the middle of the window, past the trigger line. */
  async function toBeat(page: Page, n: number) {
    await page.locator(`#beat-${n} [data-beat]`).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  }

  /** A fingerprint of the canvas pixels, and how many are TB red and ink. */
  function pixels(page: Page) {
    return canvas(page).evaluate(async (c: HTMLCanvasElement) => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let hash = 0;
      let red = 0;
      let ink = 0;
      for (let i = 0; i < data.length; i += 4) {
        hash = (hash * 31 + data[i] + data[i + 1] * 7 + data[i + 2] * 13 + data[i + 3]) | 0;
        if (data[i + 3] > 200 && data[i] > 180 && data[i + 1] < 60 && data[i + 2] < 70) red++;
        if (data[i + 3] > 200 && data[i] < 30 && data[i + 1] < 45 && data[i + 2] < 55) ink++;
      }
      return { hash, red, ink };
    });
  }

  test('opens on the field: beat 1 from the pack, prerendered, and a labelled canvas', async ({ page }) => {
    await page.goto('/data');
    const h1 = page.locator('main h1');
    await expect(h1).toHaveText('In 2024, about 724,000 Filipinos fell ill with TB.');
    await expect(h1).toHaveCSS('color', 'rgb(29, 29, 31)'); // --title (V38)
    await expect(canvas(page)).toHaveAttribute('role', 'img');
    await expect(canvas(page)).toHaveAttribute('aria-label', 'A field of 724 dots. Each dot is 1,000 people who fell ill with TB in 2024.');
    await expect(legend(page)).toHaveText(['Fell ill', '1 dot = 1,000 people']);
    await expect(page.locator('#beat-5 .visually-hidden li')).toHaveCount(11);
    await expect(page.locator('#beat-5 .visually-hidden li').first()).toHaveText('Philippines: 625');
    await expect(page.locator('#beat-6 .visually-hidden li')).toHaveText(['Philippines: +13.6%', 'World: −12.3%']);
  });

  test('each beat recolours the same field as its text scrolls in; reduced motion shows the end state at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/data');
    await expect(canvas(page)).toHaveAttribute('aria-label', /^A field of 724 dots/);
    expect((await pixels(page)).red).toBe(0);

    await toBeat(page, 2);
    await expect(canvas(page)).toHaveAttribute('aria-label', 'The same field. About two dots fall ill every day.');

    await toBeat(page, 3);
    await expect(canvas(page)).toHaveAttribute('aria-label', '179 of the 724 dots are hollow: people who were never found.');
    await expect(legend(page)).toHaveText(['Fell ill', 'Never found', '1 dot = 1,000 people']);
    const missed = await pixels(page);
    expect(missed.red).toBeGreaterThan(500);
    await page.waitForTimeout(1600);
    expect((await pixels(page)).hash, 'nothing moves under reduced motion').toBe(missed.hash);

    await toBeat(page, 4);
    await expect(canvas(page)).toHaveAttribute('aria-label', '37 dots are solid ink: people who died.');
    await expect(legend(page)).toHaveText(['Fell ill', 'Never found', 'Died', '1 dot = 1,000 people']);
    expect((await pixels(page)).ink).toBeGreaterThan((missed.ink || 0) + 500);

    await toBeat(page, 5);
    await expect(canvas(page)).toHaveAttribute('aria-label', 'Bar chart of TB rates per 100,000 people in Southeast Asia, 2024. The Philippines is highest, at 625.');
    await expect(page.locator('.story-legend')).toHaveCount(0);

    await toBeat(page, 6);
    await expect(canvas(page)).toHaveAttribute('aria-label', "Since 2015, the Philippines' TB rate rose 13.6%, while the world's fell 12.3%.");
  });

  test('animates between beats when motion is allowed', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/data');
    await page.waitForTimeout(1600);
    await toBeat(page, 3);
    await expect(canvas(page)).toHaveAttribute('aria-label', /hollow/);
    const early = await pixels(page);
    await page.waitForTimeout(1600);
    const late = await pixels(page);
    expect(late.hash).not.toBe(early.hash);
    expect(late.red).toBeGreaterThan(500);
  });

  test('stacks the stage above the text on a phone, with nothing hidden under it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/data');
    const stage = await page.locator('.story-stage').boundingBox();
    const h1 = await page.locator('main h1').boundingBox();
    expect(stage!.y).toBe(65);
    expect(stage!.width).toBe(390);
    expect(h1!.y).toBeGreaterThanOrEqual(stage!.y + stage!.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test('ends on the turn: check, find care, and the sources, in both languages', async ({ page }) => {
    for (const [path, check, find, home, h2] of [
      ['/data', 'Check your symptoms', 'Find TB care near you', '/', 'TB is curable. Testing and treatment are free at public health centers.'],
      ['/fil/data', 'Suriin ang iyong sintomas', 'Hanapin ang gamutan malapit sa iyo', '/fil', 'Nagagamot ang TB. Libre ang pagsusuri at gamutan sa mga pampublikong health center.'],
    ] as const) {
      await page.goto(path);
      const turn = page.locator('#turn');
      await expect(turn.locator('h2')).toHaveText(h2);
      await expect(turn.getByRole('link', { name: check })).toHaveAttribute('href', path.replace('data', 'check'));
      await expect(turn.getByRole('link', { name: find })).toHaveAttribute('href', home);
      await expect(turn.locator('.turn-sources a')).toHaveAttribute('href', '#charts');
    }
    await expect(page.locator('.turn-sources')).toHaveText('Pinagmulan: WHO Global Tuberculosis Report 2025 (tantiya para sa 2024), DOH. Detalye sa pahinang Datos.');
    await expect(canvas(page)).toHaveAttribute('aria-label', 'Isang hanay ng 724 tuldok. Bawat tuldok ay 1,000 taong nagkasakit ng TB noong 2024.');
  });
});

test.describe('deep links on a phone (audit B6, B37)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
  });

  /** In the viewport, below the sticky header; for a chart, once the charts have hydrated. */
  /**
   * In the viewport, below the sticky header. `charts`: wait for the charts to hydrate first;
   * 'if-near': a claim link far below the charts may never hydrate them, so wait up to 2 s,
   * then check the row holds still (B53).
   */
  async function inView(page: Page, selector: string, charts: boolean | 'if-near' = !selector.includes('claim-')) {
    const island = page.locator('astro-island:has(section.panel)');
    if (charts === true) await expect(island).not.toHaveAttribute('ssr');
    if (charts === 'if-near') await expect(island).not.toHaveAttribute('ssr', { timeout: 2000 }).catch(() => {});
    const placed = () => page.locator(selector).evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 60 && r.top < innerHeight - 40; });
    await expect.poll(placed).toBe(true);
    if (charts === 'if-near') {
      await page.waitForTimeout(500);
      expect(await placed()).toBe(true);
    }
  }

  for (const hash of ['d12', 'd16']) {
    test(`/data#${hash} lands on its chart after the charts hydrate`, async ({ page }) => {
      await page.goto(`/data#${hash}`);
      await inView(page, `#${hash}`);
      // And stays there once the charts have settled.
      await page.waitForTimeout(400);
      await inView(page, `#${hash}`);
    });
  }

  test('/data#claim-… lands on the claim row and focuses it', async ({ page }) => {
    await page.goto('/data#claim-burden-cases');
    await inView(page, '#claim-burden-cases', true); // near the charts: they hydrate, and it waits for them (B76)
    await expect(page.locator('#claim-burden-cases')).toBeFocused();
  });

  test("a Learn 'More in the data' link lands on its claim", async ({ page }) => {
    await page.goto('/learn');
    await page.locator('a[href="/data#claim-burden-deaths"]').first().click();
    await expect(page).toHaveURL(/\/data#claim-burden-deaths$/);
    // This claim sits far below the charts, which may never come near enough to hydrate, so
    // the wait for them is capped (B53, B76).
    await inView(page, '#claim-burden-deaths', 'if-near');
    await expect(page.locator('#claim-burden-deaths')).toBeFocused();
  });

  test('a switch after reading on from an "On this page" link keeps the reader where they are (B45)', async ({ page }) => {
    await page.goto('/data');
    await page.locator('.data-index a[href="#d5"]').click();
    await inView(page, '#d5');
    await chartsSettled(page); // laid out again at this width before placing #d14 (B76)
    await page.locator('#d14').evaluate((el) => scrollBy({ top: el.getBoundingClientRect().top - 120, behavior: 'instant' }));
    // A tap on the visible header link (Playwright's click would first scroll it into view).
    await page.locator('.site-header [data-lang-link="fil"]').evaluate((link: HTMLElement) => link.click());
    // The address keeps the hash (Q2a), put back without the jump to it.
    await expect(page).toHaveURL(/\/fil\/data#d5$/);
    await expect(page.locator('astro-island:has(section.panel)')).not.toHaveAttribute('ssr');
    await expect.poll(async () => Math.abs((await page.locator('#d14').boundingBox())!.y - 120)).toBeLessThanOrEqual(2);
    await page.waitForTimeout(500); // and it stays there once the charts have settled
    expect(Math.abs((await page.locator('#d14').boundingBox())!.y - 120)).toBeLessThanOrEqual(2);
  });

  test('a language switch keeps the section', async ({ page }) => {
    await page.goto('/data#d16');
    await inView(page, '#d16');
    await page.locator('.site-header [data-lang-link="fil"]').click();
    await expect(page).toHaveURL(/\/fil\/data/);
    await inView(page, '#d16');
  });

  test('a malformed hash loads without an error', async ({ page }) => {
    await page.goto('/data#%');
    await expect(page.locator('main h1')).toBeVisible();
  });

  // Step 16 (V30): a link followed on the page scrolls there smoothly with motion, and at once
  // with reduced motion. data.ts's own scroll to the link's target follows the page's
  // scroll-behavior, so it neither cuts the browser's smooth jump short nor animates when motion
  // is reduced. Every scroll event is recorded with the target's place in the window then: a
  // smooth jump passes through places between the start and the end; a jump at once shows the
  // target in its final place from the first event (scroll anchoring may still move the page,
  // never the target).
  for (const motion of ['no-preference', 'reduce'] as const) {
    test(`a chart row in "On this page" ${motion === 'reduce' ? 'jumps to its chart at once with reduced motion' : 'scrolls smoothly to its chart'}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: motion });
      await page.goto('/data');
      const row = page.locator('.data-index a[href="#d5"]');
      await row.scrollIntoViewIfNeeded();
      await scrollSettled(page);
      const start = await page.evaluate(() => {
        const target = document.getElementById('d5')!;
        const seen: { y: number; top: number }[] = [];
        (window as unknown as { seen: typeof seen }).seen = seen;
        addEventListener('scroll', () => seen.push({ y: scrollY, top: target.getBoundingClientRect().top }), { passive: true });
        return scrollY;
      });
      await row.click();
      await expect(page).toHaveURL(/\/data#d5$/);
      await inView(page, '#d5');
      await scrollSettled(page);
      const { end, endTop, seen } = await page.evaluate(() => ({
        end: scrollY,
        endTop: document.getElementById('d5')!.getBoundingClientRect().top,
        seen: (window as unknown as { seen: { y: number; top: number }[] }).seen,
      }));
      expect(end - start, 'the chart is well below the row').toBeGreaterThan(400);
      expect(seen.length).toBeGreaterThan(0);
      const between = seen.filter(({ y, top }) => y > start + 10 && y < end - 10 && Math.abs(top - endTop) > 10);
      if (motion === 'reduce') expect(between, 'no scroll event between the row and the chart').toEqual([]);
      else expect(between.length, 'scroll events between the row and the chart').toBeGreaterThan(0);
    });
  }
});

test("the Methods chevron has the contents chevron's style (audit B34)", async ({ page }) => {
  await page.goto('/data');
  const chevron = page.locator('#methods .toc-chevron');
  await expect(chevron).toHaveCSS('font-size', '26px');
  await expect(chevron).toHaveCSS('color', 'rgb(134, 134, 139)'); // --chevron, calm's (V38)
  await page.goto('/learn');
  await expect(page.locator('.toc-narrow .toc-chevron')).toHaveCSS('font-size', '26px');
});

test('the estimated or notified toggle has its own name (audit B35)', async ({ page }) => {
  for (const [path, name] of [['/data', 'Show estimated or notified cases'], ['/fil/data', 'Ipakita ang tantiya o naiulat na kaso']]) {
    await page.goto(path);
    await page.locator('#d5').scrollIntoViewIfNeeded();
    await expect(page.locator('astro-island:has(section.panel)')).not.toHaveAttribute('ssr');
    await expect(page.locator('#d5 [role="group"]')).toHaveAccessibleName(name);
  }
});

test("a wide table's scroller keeps sideways swipes to itself (audit B38)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/data');
  await page.locator('#d1').scrollIntoViewIfNeeded();
  await expect(page.locator('astro-island:has(section.panel)')).not.toHaveAttribute('ssr');
  await page.locator('#d1 button[aria-expanded]').click();
  await expect(page.locator('#d1 .dtable-scroll').first()).toHaveCSS('overscroll-behavior-x', 'contain');
});
