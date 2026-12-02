// Every test page is watched for CSP violations, console errors and uncaught exceptions,
// so the real policy (on since step 1) is exercised by every test (PLAN §5, step 2).
import { test as base, expect, type Page } from '@playwright/test';

/**
 * Watches a page from now on, before its first navigation: CSP violations, console errors other
 * than those expected, and uncaught exceptions, each kept as a line in the array it returns. The
 * fixture below watches each test's own page; a test that opens another page watches it with this.
 */
export async function watchPage(page: Page, expectedErrors: readonly RegExp[], browserName: string): Promise<string[]> {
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
  // A page transition (global.css's @view-transition) that the browser skips on a quick
  // navigation, such as a log-in's location.assign, is thrown as this uncaught error, with no
  // page code involved. In the tests the page still arrives, without the fade. Seen now and
  // then in Chromium (phase F, MY-CARE-PHASE-F-PLAN's G1); any other uncaught error still fails.
  const skippedTransition = /^Transition was aborted because of invalid state\b/;
  page.on('pageerror', (error) => {
    if (!skippedTransition.test(error.message)) problems.push(`uncaught: ${error.message}`);
  });
  return problems;
}

export const test = base.extend<{ expectedErrors: RegExp[]; pageProblems: string[] }>({
  /** Console errors a test expects, e.g. the browser's note about a 404 response. */
  expectedErrors: [[], { option: true }],
  pageProblems: [
    async ({ page, expectedErrors, browserName }, use) => {
      const problems = await watchPage(page, expectedErrors, browserName);
      await use(problems);
      expect(problems, 'CSP violations, console errors or uncaught exceptions').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
