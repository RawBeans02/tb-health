// My care's privacy check, on every care test (MY-CARE-PLAN 8.4 and T10). It watches every request
// the pages make, answered by the stub or not, and every address they show, a history change
// included. A request to another origin is stopped here, before it leaves the machine, and fails
// the test. No address may hold a phone number, a code, a PIN or a value from the made-up records.
// The tests' data follows the plan's rules (section 8): numbers in the +639000000000 pattern,
// codes in TBPH-XXXX-XXXX, and every made-up name and text holds "Sample".
import type { BrowserContext, Page } from '@playwright/test';
import { test as base, expect } from '../fixtures.ts';
import { PATIENT_CODE, PATIENT_CODES, PIN, SHARE_CODE, WORKER_CODE } from './api.ts';

/**
 * The PINs the care tests type besides PIN: a second PIN, a common one refused, one too short, and
 * the wrong PIN of the pages against the real Worker (tests/e2e/care-real/seed.ts).
 */
const OTHER_PINS = ['246810', '000000', '12345', '975310'];

/** A code's eight characters, without its prefix and dashes: a code typed without them is still a code. */
const CODE_BODIES = [SHARE_CODE, WORKER_CODE, PATIENT_CODE, ...PATIENT_CODES, 'TBPH-2222-3333'].map((code) => code.replace(/^TBPH-/, '').replace(/-/g, ''));

/** What an address must never hold, read from its path, query and fragment once decoded. */
const PRIVATE: { what: string; found: (text: string) => boolean }[] = [
  // A Philippine mobile number, written with or without +63, spaces, dashes, dots or brackets.
  { what: 'a phone number', found: (text) => /(?:63|0)9\d{9}/.test(text.replace(/[\s()+.-]/g, '')) },
  { what: 'a code', found: (text) => /TBPH[0-9A-Z]{8}/.test(text.toUpperCase().replace(/[\s-]/g, '')) || CODE_BODIES.some((body) => text.toUpperCase().replace(/[\s-]/g, '').includes(body)) },
  { what: 'a PIN', found: (text) => [PIN, ...OTHER_PINS].some((pin) => new RegExp(`(?<!\\d)${pin}(?!\\d)`).test(text)) },
  { what: 'a made-up record value', found: (text) => /sample/i.test(text) },
];

const decoded = (text: string): string => {
  try {
    return decodeURIComponent(text.replace(/\+/g, ' '));
  } catch {
    return text;
  }
};

const network = (url: URL) => /^(https?|wss?):$/.test(url.protocol);

/**
 * Watches a browser context from now on: a request to another origin is stopped before it leaves
 * the machine, and every address its pages ask for or show is kept. The function it returns lists
 * what's wrong: a request to another origin, or a private value in an address. The fixture below
 * watches each test's own context; a test that opens another context watches it with this too.
 */
export async function watchContext(context: BrowserContext, origin: string): Promise<() => string[]> {
  const addresses: string[] = [];
  const outside: string[] = [];
  // Stopped, not just noted: a leak in a test must not reach anyone. A pattern, not a function:
  // Playwright matches a pattern itself, while a function makes every request, scripts and
  // styles too, wait for a round trip to the test.
  const escaped = origin.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  await context.route(new RegExp(`^(?!${escaped}(?:[/?#]|$))(?:https?|wss?)://`), async (route) => {
    outside.push(route.request().url());
    await route.abort('blockedbyclient');
  });
  context.on('request', (request) => addresses.push(request.url()));
  const watch = (page: Page) => {
    page.on('framenavigated', (frame) => addresses.push(frame.url()));
    page.on('websocket', (socket) => addresses.push(socket.url()));
  };
  context.pages().forEach(watch);
  context.on('page', watch);

  return () => {
    const problems = outside.map((address) => `a request to another origin: ${address}`);
    for (const address of new Set(addresses)) {
      let url: URL;
      try {
        url = new URL(address);
      } catch {
        continue;
      }
      if (network(url) && url.origin !== origin) problems.push(`another origin: ${address}`);
      const text = decoded(url.pathname + url.search + url.hash);
      for (const check of PRIVATE) if (check.found(text)) problems.push(`${check.what} in ${address}`);
    }
    return [...new Set(problems)];
  };
}

export const test = base.extend<{ carePrivacy: () => string[] }>({
  carePrivacy: [
    async ({ context, baseURL }, use) => {
      const problems = await watchContext(context, new URL(baseURL!).origin);
      await use(problems);
      expect(problems(), 'requests to another origin, or private values in an address (MY-CARE-PLAN 8.4)').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
