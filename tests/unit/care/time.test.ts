// Instants and Manila dates (MY-CARE-PLAN 4.2, 8.1): the day boundary, month lengths, a leap day.
import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, isMonth, isRealDate, manilaDate, manilaDayEnd, monthDays, monthOf } from '../../../worker/time.ts';

describe('Manila dates (4.2)', () => {
  it('turn at 16:00 UTC: one millisecond apart, two dates', () => {
    expect(manilaDate(Date.parse('2026-11-17T15:59:59.999Z'))).toBe('2026-11-17');
    expect(manilaDate(Date.parse('2026-11-17T16:00:00.000Z'))).toBe('2026-11-18');
  });

  it('cross UTC midnight a day ahead: 01:00 in Manila is 17:00 UTC the day before', () => {
    expect(manilaDate(Date.parse('2026-12-31T17:00:00Z'))).toBe('2027-01-01');
  });

  it('end each day at 16:00 UTC on that date, the instant the next Manila day starts', () => {
    expect(new Date(manilaDayEnd('2026-11-17')).toISOString()).toBe('2026-11-17T16:00:00.000Z');
    expect(manilaDate(manilaDayEnd('2026-11-17'))).toBe('2026-11-18');
    expect(manilaDate(manilaDayEnd('2026-11-17') - 1)).toBe('2026-11-17');
  });
});

describe('calendar arithmetic', () => {
  it('knows real dates, months and leap days', () => {
    for (const date of ['2026-11-17', '2028-02-29', '2026-12-31']) expect(isRealDate(date), date).toBe(true);
    for (const date of ['2026-02-29', '2026-13-01', '2026-11-31', '2026-1-17', '17-11-2026', '', null, 20261117]) expect(isRealDate(date), String(date)).toBe(false);
    expect(isMonth('2026-11')).toBe(true);
    for (const month of ['2026-13', '2026-1', '2026-11-01']) expect(isMonth(month)).toBe(false);
  });

  it('adds and counts days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(daysBetween('2026-11-18', '2026-11-11')).toBe(7);
    expect(daysBetween('2026-11-11', '2026-11-18')).toBe(-7);
  });

  it('lists every day of a month', () => {
    expect(monthDays('2026-02')).toHaveLength(28);
    expect(monthDays('2028-02')).toHaveLength(29);
    expect(monthDays('2026-11').at(-1)).toBe('2026-11-30');
    expect(monthOf('2026-11-17')).toBe('2026-11');
  });
});
