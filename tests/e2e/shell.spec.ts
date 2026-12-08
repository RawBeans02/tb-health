// Step 2: header, tab bar, footer, skip link, language links and 404s (PLAN §5).
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { NAV_WIDE } from '../../src/lib/breakpoints.ts';
import { expect, test } from './fixtures.ts';
import { addFifthTab, BAR_WIDTHS, barProblems, chromeSnapshot, scrollSettled } from './helpers.ts';

const header = (page: Page) => page.locator('.site-header');
const langLink = (page: Page, lang: 'en' | 'fil') => page.locator(`.site-header [data-lang-link="${lang}"]`);

test.describe('breakpoints', () => {
  // Design v3 (HANDOFF.md, "18 Nov 2026"): the full nav from 1140px in English and 1240px in
  // Filipino (src/lib/breakpoints.ts), and the same two numbers end the footer spacer, the page's
  // bottom scroll padding, Check's pinned Next and the dot story's room for the tab bar.
  for (const lang of ['en', 'fil'] as const) {
    const edge = NAV_WIDE[lang];
    const at = (path: string) => (lang === 'en' ? path : path === '/' ? '/fil' : `/fil${path}`);
    test(`${at('/')}: desktop nav from ${edge}px, tab bar below; the footer spacer, scroll padding, Check's Next and the dot story's room switch there too`, async ({ page }) => {
      await page.setViewportSize({ width: edge - 1, height: 800 });
      await page.goto(at('/'));
      await expect(page.locator('.site-nav')).toBeHidden();
      await expect(page.locator('.tab-bar')).toBeVisible();
      await expect(page.locator('.site-footer-spacer')).toBeVisible();
      await expect(page.locator('html')).not.toHaveCSS('scroll-padding-bottom', '0px');
      await page.setViewportSize({ width: edge, height: 800 });
      await expect(page.locator('.site-nav')).toBeVisible();
      await expect(page.locator('.tab-bar')).toBeHidden();
      await expect(page.locator('.site-footer-spacer')).toBeHidden();
      await expect(page.locator('html')).toHaveCSS('scroll-padding-bottom', '0px');

      // Check's Next: 14px above the tab bar below the edge, at the bottom from it.
      await page.setViewportSize({ width: edge - 1, height: 800 });
      await page.goto(at('/check'));
      await page.getByRole('button', { name: lang === 'fil' ? 'Simulan' : 'Start' }).click();
      const next = page.locator('.next-bar');
      await expect(next).toHaveCSS('bottom', '84px');
      await page.setViewportSize({ width: edge, height: 800 });
      await expect(next).toHaveCSS('bottom', '0px');

      // The dot story keeps the tab bar's 66px clear below the edge, and none from it.
      const room = () => page.locator('.story').evaluate((el) => getComputedStyle(el).getPropertyValue('--nav-h').trim());
      await page.setViewportSize({ width: edge - 1, height: 800 });
      await page.goto(at('/data'));
      expect(await room()).toBe('66px');
      await page.setViewportSize({ width: edge, height: 800 });
      expect(await room()).toBe('0px');
    });
  }

  for (const path of ['/', '/fil', '/no-such-page', '/fil/wala-rito']) {
    test.describe(() => {
      test.use({ expectedErrors: path.includes('-') ? [/status of 404/] : [] });
      test(`${path}: no sideways scroll at 320px`, async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 640 });
        await page.goto(path);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      });
    });
  }
});

test.describe('header and tab bar', () => {
  test('match the spec at desktop width', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    expect((await header(page).boundingBox())?.height).toBe(65);
    const current = page.locator('.site-nav a[aria-current="page"]');
    await expect(current).toHaveText('Find TB care');
    await expect(current).toHaveCSS('border-bottom-color', 'rgb(15, 107, 104)'); // calm's teal (V38)
    await expect(current).toHaveCSS('font-weight', '700');
    await expect(page.locator('.site-nav a')).toHaveText(['Find TB care', 'Check symptoms', 'Learn about TB', 'The data', 'About']);
    await expect(langLink(page, 'en')).toHaveAttribute('aria-current', 'true');
    await expect(langLink(page, 'en')).toHaveCSS('background-color', 'rgb(29, 29, 31)');
    await expect(langLink(page, 'fil')).not.toHaveAttribute('aria-current');
    await expect(page.locator('.site-header [role="group"]')).toHaveAttribute('aria-label', 'Language / Wika');
  });

  test("the header's language switch is design v3's pill; the footer's keeps the box", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    const pill = page.locator('.site-header .lang-toggle');
    const box = page.locator('.site-footer .lang-toggle');
    // Both edges are 1.5px, as the browser rounds it (Chromium draws 1px at this zoom).
    const edge = await box.evaluate((el) => getComputedStyle(el).borderTopWidth);
    expect(edge).not.toBe('0px');
    await expect(pill).toHaveCSS('border-top-color', 'rgb(131, 131, 136)'); // --control-edge, #838388 (V38)
    await expect(pill).toHaveCSS('border-top-width', edge);
    await expect(pill).toHaveCSS('border-top-left-radius', '999px');
    await expect(pill).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(pill).toHaveCSS('padding-top', '2px');
    await expect(pill).toHaveCSS('column-gap', '2px');
    for (const lang of ['en', 'fil'] as const) {
      await expect(langLink(page, lang)).toHaveCSS('border-top-left-radius', '999px');
      await expect(langLink(page, lang)).toHaveCSS('border-left-width', '0px');
      expect((await langLink(page, lang).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(langLink(page, 'en')).toHaveCSS('color', 'rgb(242, 240, 234)');
    await expect(box).toHaveCSS('border-top-color', 'rgb(29, 29, 31)');
    await expect(box).toHaveCSS('border-top-left-radius', '6px');
    await expect(box.locator('a').last()).toHaveCSS('border-left-width', edge);
  });

  test("tab bar: four tabs with design v3's short labels, 60px tall, current one marked; the footer keeps the full labels", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/fil');
    const tabs = page.locator('.tab-bar a');
    await expect(tabs).toHaveText(['Hanapin', 'Suriin', 'Alamin', 'Datos']);
    await expect(page.locator('.site-footer nav a').first()).toHaveText('Hanapin ang gamutan');
    for (const box of await tabs.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) expect(box).toBeGreaterThanOrEqual(60);
    await expect(tabs.first()).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.tab-bar')).toHaveAttribute('aria-label', 'Pangunahing nabigasyon');
  });

  // Design v3's glass (chrome.css: .glass-bar on the header's layer, .glass-float on the tab bar,
  // .glass on Home's planner panel; theme.css's .tb-bar, .tb-float and .tb-glass). It turns solid
  // in CSS alone: with more contrast (an Ink edge), less transparency or no blur (a Rule edge).
  // Forced colours: forced-colors.spec.ts. Dark: dark.spec.ts.
  test('glass: the header, tab bar and planner take design v3 fills, and turn solid with an Ink edge under more contrast', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/');
    const glass = page.locator('.site-header-glass');
    const bar = page.locator('.tab-bar');
    const panel = page.locator('.planner-sheet');
    const hairline = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.cssText = 'border-bottom: 1px solid var(--hairline)';
      document.body.append(probe);
      const colour = getComputedStyle(probe).borderBottomColor;
      probe.remove();
      return colour;
    });
    await expect(glass).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.78)'); // --glass-bar, calm's (V38)
    await expect(glass).toHaveCSS('border-bottom-color', hairline);
    await expect(bar).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.78)');
    await expect(bar).toHaveCSS('border-top-color', 'rgba(255, 255, 255, 0.75)');
    await expect(panel).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.68)'); // --glass-fill, calm's (V38)
    await expect(panel).toHaveCSS('background-image', /^linear-gradient/);
    for (const el of [glass, bar, panel]) await expect(el).not.toHaveCSS('backdrop-filter', 'none');
    await page.emulateMedia({ contrast: 'more' });
    for (const el of [glass, bar, panel]) {
      await expect(el).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      await expect(el).toHaveCSS('backdrop-filter', 'none');
    }
    await expect(panel).toHaveCSS('background-image', 'none');
    await expect(glass).toHaveCSS('border-bottom-color', 'rgb(29, 29, 31)');
    await expect(bar).toHaveCSS('border-top-color', 'rgb(29, 29, 31)');
    await expect(panel).toHaveCSS('border-top-color', 'rgb(29, 29, 31)');
  });

  test('glass turns solid under reduced transparency, with a Rule edge', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium can emulate prefers-reduced-transparency (through CDP).');
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
    for (const selector of ['.site-header-glass', '.tab-bar', '.planner-sheet']) {
      await expect(page.locator(selector)).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      await expect(page.locator(selector)).toHaveCSS('backdrop-filter', 'none');
    }
    // --rule, calm's (V38, the lead's answer of 6 Dec 2026).
    await expect(page.locator('.site-header-glass')).toHaveCSS('border-bottom-color', 'rgb(209, 209, 214)');
    await expect(page.locator('.tab-bar')).toHaveCSS('border-top-color', 'rgb(209, 209, 214)');
    await expect(page.locator('.planner-sheet')).toHaveCSS('border-top-color', 'rgb(209, 209, 214)');
  });

  test('glass has a solid fallback where blur is unsupported, with a Rule edge', async ({ page }) => {
    // No browser here lacks backdrop-filter, so check the @supports rule itself, as the browser
    // reads it (tests/unit/depth.test.ts reads the stylesheet).
    await page.goto('/');
    const fallback = await page.evaluate(() =>
      [...document.styleSheets]
        .flatMap((sheet) => [...sheet.cssRules])
        .filter((rule): rule is CSSSupportsRule => rule instanceof CSSSupportsRule && /^not\b/.test(rule.conditionText) && rule.conditionText.includes('backdrop-filter'))
        .flatMap((rule) => [...rule.cssRules].map((r) => r.cssText)),
    );
    expect(fallback.join('\n')).toMatch(/\.glass, \.glass-bar, \.glass-float \{[^}]*background: var\(--surface\);[^}]*border-color: var\(--rule\)/);
  });
});

test.describe('fonts (step 17)', () => {
  test("Atkinson Hyperlegible Next comes at 400, 400 italic, 500 (design v3) and 700 from this site, the 500 the Fontsource file; Home preloads 400, 500 and 700, every other page only 400 and 700", async ({ page, request }) => {
    await page.goto('/');
    const faces = await page.evaluate(() =>
      [...document.styleSheets]
        .flatMap((sheet) => [...sheet.cssRules])
        .filter((rule): rule is CSSFontFaceRule => rule instanceof CSSFontFaceRule)
        .map((rule) => ({ family: rule.style.getPropertyValue('font-family').replace(/["']/g, ''), weight: rule.style.getPropertyValue('font-weight'), style: rule.style.getPropertyValue('font-style'), src: rule.style.getPropertyValue('src') })),
    );
    // Astro names the family with a hash ("Atkinson Hyperlegible Next-8388…"), and its metric-matched
    // fallbacks "… fallback: Arial".
    const atkinson = faces.filter((face) => /^Atkinson Hyperlegible Next-[0-9a-f]+$/.test(face.family));
    expect(atkinson.map((face) => `${face.weight} ${face.style}`).sort()).toEqual(['400 italic', '400 normal', '500 normal', '700 normal']);
    const url = /url\("?([^")]+)"?\)/.exec(atkinson.find((face) => face.weight === '500')!.src)![1];
    expect(url).toMatch(/^\/_astro\/fonts\/[0-9a-f]+\.woff2$/);
    const file = await (await request.get(url)).body();
    expect(file.equals(readFileSync('node_modules/@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-500-normal.woff2'))).toBe(true);
    // The 400 and 700 files, by the same @font-face rules.
    const fileOf = (weight: string) => /url\("?([^")]+)"?\)/.exec(atkinson.find((face) => face.weight === weight && face.style === 'normal')!.src)![1];
    const preloads = () => page.locator('link[rel="preload"][as="font"]').evaluateAll((links) => links.map((link) => link.getAttribute('href')).sort());
    // Home's first screen is its headline, in the 500 (the lead's answer, 18 Nov 2026).
    // Each page settles before the next: WebKit reports a fetch a navigation cuts short (Home's and
    // Places' facility list) as an uncaught error.
    for (const path of ['/', '/fil']) {
      await page.goto(path, { waitUntil: 'networkidle' });
      expect(await preloads(), path).toEqual([fileOf('400'), fileOf('500'), fileOf('700')].sort());
    }
    for (const path of ['/places', '/learn', '/data', '/check', '/about', '/install', '/fil/learn', '/fil/data']) {
      await page.goto(path, { waitUntil: 'networkidle' });
      expect(await preloads(), path).toEqual([fileOf('400'), fileOf('700')].sort());
    }
  });
});

test.describe('tab bar from 320 to 1440px (design v3; HANDOFF.md, 18 Nov 2026)', () => {
  // At the designer's widths: no label breaks mid-word, no tab is narrower than 44px, nothing
  // scrolls sideways, and once the full nav shows the header row stays inside its margins. Four
  // tabs, the build with Check; the test copy's three are in no-check.spec.ts; and My care's fifth,
  // which no build ships yet (V28), is added here in the test only, with Home or itself current.
  for (const path of ['/', '/fil']) {
    for (const tabs of [4, 5] as const) {
      test(`${path}: ${tabs} tabs`, async ({ page }) => {
        await page.goto(path);
        await expect(page.locator('.tab-bar li')).toHaveCount(4);
        const found: string[] = [];
        for (const current of tabs === 5 ? [false, true] : [false]) {
          if (tabs === 5) {
            await page.goto(path);
            await addFifthTab(page, current);
            await expect(page.locator('.tab-bar li')).toHaveCount(5);
          }
          for (const width of BAR_WIDTHS) {
            await page.setViewportSize({ width, height: 800 });
            found.push(...(await barProblems(page)).map((problem) => `${width}px${current ? ', My care current' : ''}: ${problem}`));
          }
        }
        expect(found).toEqual([]);
      });
    }
  }
});

test.describe('skip link', () => {
  test('appears on the first Tab and moves focus to the main content', async ({ page, browserName }) => {
    await page.goto('/');
    // Safari moves focus to links with Option+Tab.
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
    const skip = page.locator('.skip-link');
    await expect(skip).toBeFocused();
    await expect(skip).toHaveText('Skip to content');
    expect((await skip.boundingBox())?.y).toBeGreaterThanOrEqual(0);
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
  });

  // Hidden until focused at any default text size (V35, 21 Nov 2026). At a fixed 64px above the
  // page its bottom showed once large text made it taller than that: Filipino's wraps at the default
  // 16px on pages 220px wide or narrower, and from a 28px default text size it showed in both
  // languages at every width. Focused, it's whole on screen, 8px from the top (README:127), and
  // Enter still moves focus to the content. Chromium sets the default text size through CDP; the
  // 16px rows run in WebKit too.
  const SKIP_ROWS: [number, number[]][] = [
    [16, [190, 200, 210, 220, 230, 240, 320, 1440]],
    [20, [220, 240, 260, 280, 320]],
    [24, [200, 240, 280, 300, 320, 390]],
    [26, [200, 225, 320, 360, 390, 414]],
    [28, [320, 390, 768, 1440]],
    [32, [320, 360, 390, 414, 768, 1440]],
  ];
  for (const [px, widths] of SKIP_ROWS) {
    for (const lang of ['en', 'fil'] as const) {
      test(`${lang} with a ${px}px default text size, ${widths.join(', ')}px: hidden until focused, then whole on screen, and Enter moves focus to the content`, async ({ page, browserName }) => {
        test.skip(px !== 16 && browserName !== 'chromium', 'sets the default text size through CDP');
        if (px !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: px } });
        const skip = page.locator('.skip-link');
        const box = (el: Element) => {
          const r = el.getBoundingClientRect();
          return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height };
        };
        for (const width of widths) {
          const at = `${lang} ${width}px, ${px}px`;
          await page.setViewportSize({ width, height: 844 });
          await page.goto(lang === 'en' ? '/' : '/fil');
          expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), at).toBe(`${px}px`);
          const hidden = await skip.evaluate(box);
          expect(hidden.bottom, `${at}: the hidden link shows`).toBeLessThanOrEqual(0);
          await skip.focus();
          const shown = await skip.evaluate(box);
          expect(shown.top, `${at}: focused, 8px from the top`).toBe(8);
          expect(Math.abs(shown.height - hidden.height), `${at}: focused, the same height`).toBeLessThanOrEqual(0.5);
          expect(shown.left, `${at}: focused, inside the page`).toBeGreaterThanOrEqual(0);
          expect(shown.right, `${at}: focused, inside the page`).toBeLessThanOrEqual(width);
          expect(shown.bottom, `${at}: focused, inside the page`).toBeLessThanOrEqual(844);
          await page.keyboard.press('Enter');
          await expect(page.locator('main#main'), at).toBeFocused();
        }
      });
    }
  }
});

test.describe('footer', () => {
  test('has the pack safety and emergency lines and the data date', async ({ page }) => {
    await page.goto('/fil');
    const footer = page.locator('.site-footer');
    await expect(footer.locator('.site-footer-emergency a')).toHaveAttribute('href', 'tel:911');
    await expect(footer).toContainText('Emergency? Tumawag sa 911.');
    // The v8 pack's safety line: a full stop where the em dash was (V8).
    await expect(footer).toContainText('Kung dalawang linggo ka nang inuubo o higit pa, magpasuri. Libre ito sa mga pampublikong health center.');
    await expect(footer).toContainText(/Datos: WHO Global Tuberculosis Report 2025, DOH, PhilHealth\. Huling update: \d{1,2} \p{L}+ \d{4}\./u);
    // "Aksesibilidad" in Filipino (V11).
    await expect(footer.locator('nav a')).toHaveText(['Hanapin ang gamutan', 'Suriin ang sintomas', 'Alamin ang TB', 'Ang datos', 'Aksesibilidad', 'I-install ang app', 'Tungkol sa amin']);
    await expect(footer.locator('nav a', { hasText: 'Aksesibilidad' })).toHaveAttribute('href', '/fil/about#accessibility');
    await page.goto('/');
    await expect(footer).toContainText("If you've had a cough for 2 weeks or more, get tested. It's free at public health centers.");
    await expect(footer.locator('nav a', { hasText: 'Accessibility' })).toHaveAttribute('href', '/about#accessibility');
  });

  test('hides "Install the app" in the installed app', async ({ page }) => {
    await page.goto('/');
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-standalone', 'false');
    await expect(html).toHaveAttribute('data-online', 'true');
    await expect(html).toHaveAttribute('data-platform', 'desktop');
    const install = page.locator('.site-footer .install-entry');
    await expect(install).toBeVisible();
    await page.evaluate(() => document.documentElement.setAttribute('data-standalone', 'true'));
    await expect(install).toBeHidden();
  });
});

test.describe('language links', () => {
  test('carry the query and hash, save the choice and switch pages', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?need=all#x');
    await expect(langLink(page, 'fil')).toHaveAttribute('href', '/fil?need=all#x');
    await langLink(page, 'fil').click();
    await page.waitForURL((url) => url.pathname === '/fil');
    expect(page.url()).toMatch(/\/fil\?need=all#x$/);
    expect(await page.evaluate(() => localStorage.getItem('tbph-lang'))).toBe('fil');
    await expect(langLink(page, 'fil')).toHaveAttribute('aria-current', 'true');

    await langLink(page, 'en').click();
    await page.waitForURL((url) => url.pathname === '/');
    expect(await page.evaluate(() => localStorage.getItem('tbph-lang'))).toBe('en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  // A switch from an address with a hash (B69): the twin opens without it, so the browser's
  // jump can't beat the saved place, and gets it back only after load. Written earlier, at
  // the end of parsing the browser would scroll to it after all, and to #main (tabindex -1)
  // it would move focus too (B83).
  for (const [name, start, follow, later, hash] of [
    ["About, from the footer's Accessibility link", '/', '.site-footer a[href="/about#accessibility"]', '#numbers', '#accessibility'],
    ['Learn, from a contents link', '/learn', '.toc-narrow a[href="#l2"]', '#l6', '#l2'],
    ['About, from the skip link', '/about', '.skip-link', '#numbers', '#main'],
  ] as const) {
    test(`${name}: a switch keeps the place and the hash, and focus doesn't move (B69)`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(start);
      await page.locator(follow).evaluate((link: HTMLElement) => link.click());
      await page.waitForURL((url) => url.hash === hash);
      // Following a link to another page, the cross-fade (V30) holds the jump to its hash until it
      // ends: wait for it to end and the page to be still, or that late jump undoes the scroll
      // below (step 17: Chromium, in every run, at the step 16 code too).
      await page.waitForFunction(() => !(document as Document & { activeViewTransition?: unknown }).activeViewTransition);
      await scrollSettled(page);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.locator(later).evaluate((el) => scrollBy({ top: el.getBoundingClientRect().top - 120, behavior: 'instant' }));
      await expect.poll(async () => Math.abs((await page.locator(later).boundingBox())!.y - 120)).toBeLessThanOrEqual(1);
      const before = (await page.locator(later).boundingBox())!.y;
      await page.locator('.site-header [data-lang-link="fil"]').evaluate((link: HTMLElement) => link.click());
      await page.waitForURL((url) => url.pathname.startsWith('/fil/'), { waitUntil: 'load' });
      // The hash is back in the address, and two frames have passed.
      await expect.poll(() => new URL(page.url()).hash).toBe(hash);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
      expect(Math.abs((await page.locator(later).boundingBox())!.y - before)).toBeLessThanOrEqual(2);
      await expect(langLink(page, 'en')).toHaveAttribute('href', new RegExp(`${hash}$`));

      // Back on the source page, its Filipino link carries the hash again. Independent of the
      // back-forward cache: a stale link, then a pageshow from the cache, which refreshes it.
      await page.goBack({ waitUntil: 'load' });
      expect(new URL(page.url()).hash).toBe(hash);
      await expect(langLink(page, 'fil')).toHaveAttribute('href', new RegExp(`${hash}$`));
      await langLink(page, 'fil').evaluate((link) => link.setAttribute('href', '/stale'));
      await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      await expect(langLink(page, 'fil')).toHaveAttribute('href', new RegExp(`${hash}$`));
    });
  }

  test('a saved Filipino choice sends English pages to their twin, keeping query and hash (Q2b)', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#tbph-places option').first()).toBeAttached(); // Home's list has loaded
    await page.evaluate(() => localStorage.setItem('tbph-lang', 'fil'));
    await page.goto('/?need=all#x');
    await page.waitForURL((url) => url.pathname === '/fil');
    expect(page.url()).toMatch(/\/fil\?need=all#x$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'fil');
  });

  test('switch in place on pages holding state, matching a fresh load of the other language', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/fil');
    const fil = await chromeSnapshot(page);
    await page.goto('/');
    await expect(page.locator('#tbph-places option').first()).toBeAttached(); // Home's island has hydrated
    const en = await chromeSnapshot(page);

    // An island holding state (e.g. a location fix on Home) sets this.
    await page.evaluate(() => {
      document.documentElement.dataset.langSwitch = 'inplace';
      (window as unknown as { stayed: boolean }).stayed = true;
    });
    const events = page.evaluate(() => new Promise<string>((resolve) => document.addEventListener('tbph:lang', (e) => resolve((e as CustomEvent).detail.lang), { once: true })));
    await langLink(page, 'fil').click();
    expect(await events).toBe('fil');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fil');
    expect(new URL(page.url()).pathname).toBe('/fil');
    expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
    expect(await chromeSnapshot(page)).toEqual(fil);

    await page.locator('.site-footer [data-lang-link="en"]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    expect(await chromeSnapshot(page)).toEqual(en);
    expect(await page.evaluate(() => localStorage.getItem('tbph-lang'))).toBe('en');
  });
});

test.describe('404', () => {
  test.use({ expectedErrors: [/status of 404/] });

  for (const [path, lang, h1, twin] of [
    ['/no-such-page?a=1', 'en', "We can't find that page.", '/fil/no-such-page?a=1'],
    ['/fil/wala-rito', 'fil', 'Hindi namin mahanap ang pahinang iyon.', '/wala-rito'],
  ] as const) {
    test(`${path} is a 404 in ${lang}`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('h1')).toHaveText(h1);
      await expect(page.locator('h1')).toHaveCSS('color', 'rgb(29, 29, 31)'); // --title (V38)
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
      await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
      await expect(langLink(page, lang === 'en' ? 'fil' : 'en')).toHaveAttribute('href', twin);
      await expect(page.locator('main .btn')).toHaveCount(2);
    });
  }

  test('a saved Filipino choice turns an English 404 into the Filipino one', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#tbph-places option').first()).toBeAttached(); // Home's list has loaded
    await page.evaluate(() => localStorage.setItem('tbph-lang', 'fil'));
    await page.goto('/no-such-page');
    await page.waitForURL((url) => url.pathname === '/fil/no-such-page');
    await expect(page.locator('h1')).toHaveText('Hindi namin mahanap ang pahinang iyon.');
  });

  test('an English 404 served at a /fil address stays put (a host with one root 404)', async ({ page }) => {
    const english404 = await (await page.request.get('/no-such-page')).text();
    await page.route('**/fil/no-such-page', (route) => route.fulfill({ status: 404, contentType: 'text/html', body: english404 }));
    await page.goto('/');
    await page.evaluate(() => localStorage.setItem('tbph-lang', 'fil'));
    await page.goto('/fil/no-such-page');
    await expect(page.locator('h1')).toHaveText("We can't find that page.");
    expect(new URL(page.url()).pathname).toBe('/fil/no-such-page');
  });
});

// Step 15.3, phone feel: the computed styles behind tests/unit/phone-feel.test.ts. A finger's
// press, the toolbar and the installed app are on the owner's device list.
test.describe('phone feel (step 15.3)', () => {
  /** A computed style, by its CSS name, of the first match. */
  const style = (page: Page, selector: string, property: string) =>
    page.locator(selector).first().evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), property);
  /** user-select, or -webkit-user-select where an engine has only that. */
  const userSelect = (page: Page, selector: string) =>
    page.locator(selector).first().evaluate((el) => getComputedStyle(el).getPropertyValue('user-select') || getComputedStyle(el).getPropertyValue('-webkit-user-select'));

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test('controls flash nothing, take a tap at once and select no label; content stays selectable', async ({ page, browserName }) => {
    await page.goto('/');
    await expect(page.locator('[data-choice]').first()).toBeVisible();
    // Touch properties: an engine without one drops the rule. Desktop Chromium has both.
    const has = await page.evaluate(() => ({ tap: CSS.supports('-webkit-tap-highlight-color', 'transparent'), touch: CSS.supports('touch-action', 'manipulation') }));
    if (browserName === 'chromium') expect(has).toEqual({ tap: true, touch: true });
    for (const control of ['.locate', '.tab-bar a', '[data-choice]', '.site-header-brand']) {
      if (has.tap) expect(await style(page, control, '-webkit-tap-highlight-color'), control).toBe('rgba(0, 0, 0, 0)');
      if (has.touch) expect(await style(page, control, 'touch-action'), control).toBe('manipulation');
    }
    for (const control of ['.locate', '.tab-bar a', '[data-choice]']) expect(await userSelect(page, control), control).toBe('none');
    // Content people copy, links among it: the lede, the wordmark, the emergency number.
    for (const content of ['.hero-lede', '.site-header-brand', '.site-footer-emergency a']) expect(await userSelect(page, content), content).not.toBe('none');
  });

  // Step 16 (V30): Design v2's press adds a 0.97 scale on buttons (not on the choice rows, which
  // are labels), and both ease over 140ms; with reduced motion the 0.82 shows at once, unscaled.
  for (const motion of ['no-preference', 'reduce'] as const) {
    test(`a press dims a button and a choice row to 0.82 until it is let go, and scales the button ${motion === 'reduce' ? 'not at all with reduced motion' : 'to 0.97'}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: motion });
      await page.goto('/');
      await expect(page.locator('#tbph-places option').first()).toBeAttached();
      for (const [selector, scales] of [
        ['.locate', motion === 'no-preference'],
        ['[data-choice]', false],
      ] as const) {
        const control = page.locator(selector).first();
        await control.scrollIntoViewIfNeeded();
        await scrollSettled(page);
        await expect(control, selector).toHaveCSS('opacity', '1');
        await expect(control, selector).toHaveCSS('transform', 'none');
        await expect(control, selector).toHaveCSS('transition-duration', motion === 'reduce' ? '0s' : '0.14s, 0.14s');
        const box = (await control.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await expect(control, `${selector}, pressed`).toHaveCSS('opacity', '0.82');
        await expect(control, `${selector}, pressed`).toHaveCSS('transform', scales ? 'matrix(0.97, 0, 0, 0.97, 0, 0)' : 'none');
        await page.mouse.up();
        // "Use my location" finds no permission and says so; the first row was already chosen.
        await expect(control, `${selector}, let go`).toHaveCSS('opacity', '1');
        await expect(control, `${selector}, let go`).toHaveCSS('transform', 'none');
      }
    });
  }

  test('in-page jumps scroll smoothly and pages cross-fade with motion, and neither with reduced motion (V30)', async ({ page, browserName }) => {
    for (const motion of ['no-preference', 'reduce'] as const) {
      await page.emulateMedia({ reducedMotion: motion });
      await page.goto('/learn');
      await expect(page.locator('html'), motion).toHaveCSS('scroll-behavior', motion === 'reduce' ? 'auto' : 'smooth');
    }
    // The built stylesheet keeps the cross-fade's at-rule, inside the motion query (Chromium has
    // cross-document view transitions; an engine without them drops the rule as it parses).
    if (browserName !== 'chromium') return;
    const fades = await page.evaluate(() =>
      [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).some((rule) => rule instanceof CSSMediaRule && rule.conditionText.includes('no-preference') && rule.cssText.includes('@view-transition')),
    );
    expect(fades, 'the @view-transition rule reaches the browser').toBe(true);
  });

  // Step 16 (V30): the cross-fade itself, not only its rule. A page records whether it was revealed
  // with a view transition (pagereveal's viewTransition) through a script added before the page's
  // own. Chromium only: it has cross-document view transitions and pagereveal.
  test('a link to another page cross-fades with motion, and not with reduced motion (V30)', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'cross-document view transitions and pagereveal: checked in Chromium');
    await page.addInitScript(() => {
      addEventListener('pagereveal', (event) => {
        const transition = (event as Event & { viewTransition?: unknown }).viewTransition;
        (window as unknown as { revealed: string }).revealed = transition ? 'cross-fade' : 'none';
      });
    });
    for (const motion of ['no-preference', 'reduce'] as const) {
      await page.emulateMedia({ reducedMotion: motion });
      await page.goto('/learn');
      await expect.poll(() => page.evaluate(() => (window as unknown as { revealed?: string }).revealed), 'the first page, opened directly').toBe('none');
      await page.locator('.tab-bar a[href="/data"]').click();
      await page.waitForURL('**/data');
      await expect.poll(() => page.evaluate(() => (window as unknown as { revealed?: string }).revealed), motion).toBe(motion === 'reduce' ? 'none' : 'cross-fade');
    }
  });

  test('every text field and menu is 16px or larger, so iOS never zooms into one', async ({ page }) => {
    for (const [path, width] of [
      ['/', 390],
      ['/places', 1280],
      ['/data', 390],
    ] as const) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(path);
      const fields = page.locator('input:not([type="radio"]):not([type="checkbox"]), select, textarea');
      await expect(fields.first(), path).toBeAttached();
      const sizes = await fields.evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).fontSize)));
      expect(Math.min(...sizes), `${path}: ${sizes.join(', ')}px`).toBeGreaterThanOrEqual(16);
    }
  });
});
