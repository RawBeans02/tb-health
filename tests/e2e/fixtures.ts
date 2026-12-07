// Every test page is watched for CSP violations, console errors and uncaught exceptions,
// so the real policy (on since step 1) is exercised by every test (PLAN §5, step 2).
import { test as base, expect } from '@playwright/test';

/**
 * 7 Dec 2026, 10:00 in Asia/Manila (UTC+8 all year): the date the browser specs that open place
 * pages fix, with `test.use({ fixedNow: FIXED_NOW })`. A place page decides the passed-date note
 * (V39) in the browser, from the visitor's clock, so with the real clock those specs would change
 * on the day a place's accreditation date passes: the sample's Bangued, which most of them open,
 * on 1 Jan 2027.
 */
export const FIXED_NOW = new Date('2026-12-07T02:00:00Z');

export const test = base.extend<{ expectedErrors: RegExp[]; fixedNow: Date | null; pageProblems: string[] }>({
  /** Console errors a test expects, e.g. the browser's note about a 404 response. */
  expectedErrors: [[], { option: true }],
  /**
   * A fixed Date for every page of the test's context (Playwright's clock.setFixedTime: timers keep
   * running), or null for the real clock. Opt-in: the clock also stands in for setTimeout,
   * requestAnimationFrame and performance, so it's on only where a spec asks for it.
   * Leaflet times its tile fade-in and its animated pans with Date, so under a fixed Date the
   * Places map's tiles stay transparent and an animated pan never ends (no moveend). No check here
   * needs either. A map test that does should leave fixedNow off, or try clock.setSystemTime,
   * which starts Date at the given time and lets it run (not tried here).
   */
  fixedNow: [null, { option: true }],
  context: async ({ context, fixedNow }, use) => {
    if (fixedNow) await context.clock.setFixedTime(fixedNow);
    await use(context);
  },
  pageProblems: [
    async ({ page, expectedErrors, browserName }, use) => {
      // WebKit reports its own <select> internals as a style-src violation (seen with a bare
      // <select> under a strict CSP, no page code involved). Chromium has no such quirk, so it
      // still catches any real violation of ours.
      const browserQuirks =
        browserName === 'webkit' ? [/^Refused to apply a stylesheet because its hash, its nonce, or 'unsafe-inline'/, /^CSP violation: style-src-attr blocked inline$/] : [];
      const problems: string[] = [];
      await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (event) => {
          console.error(`CSP violation: ${event.violatedDirective} blocked ${event.blockedURI || 'inline'}`);
        });
      });
      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        const text = message.text();
        if (![...expectedErrors, ...browserQuirks].some((pattern) => pattern.test(text))) problems.push(`console: ${text}`);
      });
      page.on('pageerror', (error) => problems.push(`uncaught: ${error.message}`));
      await use(problems);
      expect(problems, 'CSP violations, console errors or uncaught exceptions').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
