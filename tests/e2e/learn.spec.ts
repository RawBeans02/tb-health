// Step 8: Learn (PLAN §5). Step 16: its seven figures (v9).
import { learn } from '../../src/content/learn.ts';
import { expect, test } from './fixtures.ts';
import { scrollSettled } from './helpers.ts';

test.describe('Learn', () => {
  test("the title is design v3's display (Learn.dc.html:46): Atkinson 500 in --title (V38), 40px at 320px and 88px at 1440px", async ({ page }) => {
    for (const [width, size] of [[320, '40px'], [1440, '88px']] as const) {
      for (const [path, title] of [['/learn', 'Learn about TB'], ['/fil/learn', 'Alamin ang TB']] as const) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        const h1 = page.locator('main h1');
        await expect(h1).toHaveText(title);
        await expect(h1).toHaveClass('display');
        await expect(h1).toHaveCSS('font-size', size);
        await expect(h1).toHaveCSS('font-weight', '500');
        await expect(h1).toHaveCSS('color', 'rgb(29, 29, 31)'); // --title (V38)
      }
    }
  });

  test('one H1, ten sections, the pack copy with its italics, steps and bullets', async ({ page }) => {
    await page.goto('/learn');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText('Learn about TB');
    await expect(page.locator('.learn-section > h2')).toHaveCount(10);
    await expect(page.locator('#l1 i')).toHaveText('Mycobacterium tuberculosis');
    await expect(page.locator('#l5 .learn-steps li')).toHaveCount(3);
    await expect(page.locator('#l8 .learn-bullets li')).toHaveCount(4);
    await expect(page.locator('#l5 .learn-actions a')).toHaveText(['Check your symptoms', 'Find TB care near you']);
    await expect(page.locator('#l5 .learn-actions .btn--primary')).toHaveCSS('min-height', '58px');
  });

  test('L5 in the v8 pack’s words: a colon in the heading (V8), YAKAP in step 1 (V10), in both languages', async ({ page }) => {
    await page.goto('/learn');
    await expect(page.locator('#l5 h2')).toHaveText("Getting tested: it's free");
    await expect(page.locator('#l5 .learn-steps li').first()).toHaveText(
      "A health worker asks about your symptoms and may send you for a chest X-ray. PhilHealth's YAKAP package (formerly Konsulta) covers chest X-rays for members registered at a YAKAP clinic.",
    );
    await page.goto('/fil/learn');
    await expect(page.locator('#l5 h2')).toHaveText('Magpasuri: libre ito');
    await expect(page.locator('#l5 .learn-steps li').first()).toHaveText(
      'Tatanungin ka ng health worker tungkol sa iyong mga sintomas at maaaring ipa-chest X-ray ka. Sakop ng YAKAP package ng PhilHealth (dating Konsulta) ang chest X-ray para sa mga miyembrong rehistrado sa isang YAKAP clinic.',
    );
  });

  test('every "More in the data" link goes to its claim on the Data page, in the page language', async ({ page }) => {
    for (const [path, prefix] of [
      ['/learn', '/data#claim-'],
      ['/fil/learn', '/fil/data#claim-'],
    ] as const) {
      await page.goto(path);
      const hrefs = await page.locator('.claim-more').evaluateAll((els) => els.map((el) => el.getAttribute('href') ?? ''));
      expect(hrefs).toHaveLength(15); // L4's and L9's numbers are in their figures (V30)
      for (const h of hrefs) expect(h.startsWith(prefix), h).toBe(true);
    }
  });

  test('myths and facts: an ARIA table, two columns from 720px, stacked with labels below', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/learn');
    const table = page.getByRole('table', { name: 'Myths and facts' });
    await expect(table.getByRole('row')).toHaveCount(10);
    await expect(table.getByRole('columnheader')).toHaveText(['Myth', 'Fact']);
    await expect(table.locator('.myth-label').first()).toBeHidden();
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(table.locator('.myths-head')).toBeHidden();
    await expect(table.locator('.myth-label').first()).toBeVisible();
  });

  test('contents: collapsible below 1080px, a sticky sidebar with scroll-spy from 1080px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/learn');
    const details = page.locator('.toc-narrow');
    await expect(page.locator('.toc-wide')).toBeHidden();
    await details.locator('summary').click();
    await expect(details.getByRole('link', { name: 'Treatment' })).toHaveAttribute('href', '#l6');

    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(details).toBeHidden();
    await page.locator('#l6').scrollIntoViewIfNeeded();
    await page.evaluate(() => scrollBy(0, 1));
    await expect(page.locator('.toc-wide [aria-current="location"]')).toHaveText('Treatment');
  });

  test('"Back to top" scrolls up and moves focus to the main content', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/learn');
    await page.locator('#l9 .to-top').scrollIntoViewIfNeeded();
    await page.locator('#l9 .to-top').click();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect(page.locator('main#main')).toBeFocused();
  });

  test('switching language mid-page at 390px keeps the section in place', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/learn');
    await page.evaluate(() => {
      const top = document.getElementById('l6')!.getBoundingClientRect().top + scrollY;
      scrollTo(0, top - 120);
    });
    // Smooth since step 16 (V30): switch once the page has got there.
    await scrollSettled(page);
    await page.locator('.site-footer [data-lang-link="fil"]').evaluate((a) => (a as HTMLElement).click());
    await page.waitForURL((url) => url.pathname === '/fil/learn');
    await expect(page.locator('#l6 h2')).toHaveText('Gamutan');
    // Within sub-pixel rounding of where it was.
    await expect.poll(() => page.evaluate(() => Math.abs(document.getElementById('l6')!.getBoundingClientRect().top - 120))).toBeLessThanOrEqual(2);
  });

  test('has no sideways scroll at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/fil/learn');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
});

test.describe("Learn's figures (v9, step 16)", () => {
  const FIGURED = ['l1', 'l2', 'l3', 'l4', 'l6', 'l7', 'l9'];
  const fill = (text: string, n: number) => text.replace('{n}', String(n));

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    for (const lang of ['en', 'fil'] as const) {
      test(`${lang}: seven figures, each named by its caption, with the pack's labels and the data's numbers`, async ({ page }) => {
        await page.goto(lang === 'en' ? '/learn' : '/fil/learn');
        // No script ran: prepaint.js sets data-platform on every page.
        await expect(page.locator('html')).not.toHaveAttribute('data-platform');
        await expect(page.locator('figure')).toHaveCount(7);
        for (const id of ['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l8', 'l9', 'l10']) {
          const figure = page.locator(`#${id} figure`);
          if (!FIGURED.includes(id)) {
            await expect(figure, id).toHaveCount(0);
            continue;
          }
          const caption = learn[`${id}_fig_title` as keyof typeof learn][lang];
          await expect(page.getByRole('figure', { name: caption, exact: true }), id).toBeVisible();
          await expect(figure.locator('figcaption'), id).toHaveText(caption);
          // After the section's text, before its "By the numbers" (L2 and L9 have none: their sources).
          expect(await figure.evaluate((f) => [f.previousElementSibling?.className, f.nextElementSibling?.className]), id).toEqual(['learn-p', ['l2', 'l9'].includes(id) ? 'learn-sources' : 'by-numbers']);
        }
        // The drawings, by the pack's labels: role="img", or text (L4).
        for (const key of ['l1_fig_ariaA', 'l1_fig_ariaB', 'l2_fig_ariaAir', 'l3_fig_aria', 'l6_fig_aria', 'l7_fig_aria'] as const) {
          await expect(page.getByRole('img', { name: learn[key][lang], exact: true }), key).toBeVisible();
        }
        await expect(page.getByRole('img', { name: fill(learn.l9_fig_all[lang], 42), exact: true })).toBeVisible();
        await expect(page.getByRole('img', { name: fill(learn.l9_fig_dr[lang], 90), exact: true })).toBeVisible();
        await expect(page.locator('#l9 .fig-grid').first().locator('.is-on')).toHaveCount(42);
        await expect(page.locator('#l9 .fig-grid').last().locator('.is-on')).toHaveCount(90);
        // L4: a text list, its bars hidden from the accessibility tree, their widths the data's.
        const rows = page.locator('#l4 .fig-bars li');
        await expect(rows.locator('.fig-bar-label')).toHaveText(
          (['alcohol', 'smoking', 'undernutrition', 'diabetes', 'hiv'] as const).map((k, i) => `${learn[`l4_fig_${k}`][lang]}${['71,000', '67,000', '61,000', '53,000', '4,600'][i]}`),
        );
        await expect(page.locator('#l4 .fig-bar[aria-hidden="true"]')).toHaveCount(5);
        const shares = await page.locator('#l4 .fig-bar').evaluateAll((bars) => bars.map((b) => b.firstElementChild!.getBoundingClientRect().width / b.getBoundingClientRect().width));
        [1, 0.942, 0.861, 0.749, 0.065].forEach((share, i) => expect(shares[i]).toBeCloseTo(share, 2));
        // L2's "Not through" is a list.
        await expect(page.locator('#l2 .fig-nots li')).toHaveText([learn.l2_fig_not1[lang], learn.l2_fig_not2[lang], learn.l2_fig_not3[lang]]);
      });
    }
  });

  for (const scheme of ['light', 'dark'] as const) {
    test.describe(scheme, () => {
      test.use({ colorScheme: scheme });
      for (const width of [320, 390]) {
        test(`nothing scrolls sideways at ${width}px, page or figure, in English and Filipino`, async ({ page }) => {
          await page.setViewportSize({ width, height: 800 });
          for (const path of ['/learn', '/fil/learn']) {
            await page.goto(path);
            expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(width);
            const wide = await page.locator('figure, figure *').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'hidden').map((el) => el.getAttribute('class') || el.tagName));
            expect(wide, path).toEqual([]);
          }
        });
      }
    });
  }
});
