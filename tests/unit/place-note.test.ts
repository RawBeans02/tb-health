// V39: the note under a passed accreditation date on the place page. Passed means the date is
// before today in Asia/Manila; on the date itself it hasn't. The page decides it in the
// browser, so the visitor's own clock and time zone must not move the answer.
import { afterEach, describe, expect, it } from 'vitest';
import { manilaToday } from '../../scripts/launch-check.mjs';
import { accrPassed, manilaDate } from '../../src/lib/place-details.ts';

// Manila's midnight is 16:00 UTC the day before (UTC+8, no daylight saving).
const at = (iso: string) => new Date(iso);
const EXPIRY = '2026-12-31';

/** Asia/Manila's date by Intl's time-zone data, from its parts (en-CA's own format has changed in browsers before). */
function intlManila(now: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now).map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

describe('manilaDate', () => {
  it("turns at Manila's midnight, 16:00 UTC", () => {
    expect(manilaDate(at('2026-12-31T15:59:59.999Z'))).toBe('2026-12-31');
    expect(manilaDate(at('2026-12-31T16:00:00.000Z'))).toBe('2027-01-01');
  });

  it("agrees with Intl's Asia/Manila and with launch-check's date, every 37 minutes for 40 days and on each day of two years", () => {
    const instants: Date[] = [];
    for (let t = Date.parse('2026-12-01T00:00:00Z'); t < Date.parse('2027-01-10T00:00:00Z'); t += 37 * 60 * 1000) instants.push(new Date(t));
    for (let t = Date.parse('2026-01-01T15:59:59Z'); t < Date.parse('2028-01-01T00:00:00Z'); t += 24 * 60 * 60 * 1000) instants.push(new Date(t), new Date(t + 1000));
    for (const now of instants) {
      expect(manilaDate(now), now.toISOString()).toBe(intlManila(now));
      expect(manilaDate(now), now.toISOString()).toBe(manilaToday(now));
    }
  });
});

describe('accrPassed: before today in Asia/Manila (V39)', () => {
  it('the day before the date: not passed, to its last moment', () => {
    expect(accrPassed(EXPIRY, at('2026-12-29T16:00:00Z'))).toBe(false); // 30 Dec, 00:00 in Manila
    expect(accrPassed(EXPIRY, at('2026-12-30T15:59:59.999Z'))).toBe(false); // 30 Dec, 23:59:59.999
  });

  it('the date itself: not passed, from its first moment to its last', () => {
    expect(accrPassed(EXPIRY, at('2026-12-30T16:00:00Z'))).toBe(false); // 31 Dec, 00:00 in Manila
    expect(accrPassed(EXPIRY, at('2026-12-31T04:00:00Z'))).toBe(false); // 31 Dec, noon
    expect(accrPassed(EXPIRY, at('2026-12-31T15:59:59.999Z'))).toBe(false); // 31 Dec, 23:59:59.999
  });

  it("the day after: passed, from Manila's midnight", () => {
    expect(accrPassed(EXPIRY, at('2026-12-31T16:00:00Z'))).toBe(true); // 1 Jan, 00:00 in Manila
    expect(accrPassed(EXPIRY, at('2027-01-01T04:00:00Z'))).toBe(true); // 1 Jan, noon
    expect(accrPassed(EXPIRY, at('2027-06-30T04:00:00Z'))).toBe(true);
  });

  it('a place with no date shown never has a passed date', () => {
    for (const accr of ['', 'Not listed', '2026-1-5', '31 December 2026', ' 2026-12-31']) expect(accrPassed(accr, at('2030-01-01T00:00:00Z')), accr).toBe(false);
  });
});

describe("accrPassed: the visitor's clock in another time zone", () => {
  const before = process.env.TZ;
  afterEach(() => {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  });

  it("behind Manila (Los Angeles): passed in Manila while the visitor's own date is still the date itself", () => {
    process.env.TZ = 'America/Los_Angeles';
    const now = at('2026-12-31T16:30:00Z'); // 1 Jan, 00:30 in Manila; 31 Dec, 08:30 in Los Angeles
    // The visitor's own calendar says 31 Dec, the date itself (and shows the zone took effect).
    expect([now.getFullYear(), now.getMonth() + 1, now.getDate()]).toEqual([2026, 12, 31]);
    expect(accrPassed(EXPIRY, now)).toBe(true);
  });

  it("ahead of Manila (Kiritimati, UTC+14): not passed while the visitor's own date is already the day after", () => {
    process.env.TZ = 'Pacific/Kiritimati';
    const now = at('2026-12-31T15:30:00Z'); // 31 Dec, 23:30 in Manila; 1 Jan, 05:30 in Kiritimati
    // The visitor's own calendar already says 1 Jan.
    expect([now.getFullYear(), now.getMonth() + 1, now.getDate()]).toEqual([2027, 1, 1]);
    expect(accrPassed(EXPIRY, now)).toBe(false);
  });
});
