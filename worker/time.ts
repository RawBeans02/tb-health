// Instants and dates (MY-CARE-PLAN 3.1, 4.2). An instant is milliseconds UTC from the Worker's
// clock, never the phone's. A date a record refers to is a calendar date in Asia/Manila,
// YYYY-MM-DD. "Today" is always manilaDate(ctx.now): the phone never says what day it is.
// Manila keeps +08:00 all year, but the date comes from Intl with the zone named, in this one
// function, so the API tests on workerd prove the runtime knows the zone (plan 4.2, open).

const DAY = 86_400_000;
const MANILA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' });

/** The Manila date of an instant. */
export function manilaDate(ms: number): string {
  const parts = Object.fromEntries(MANILA.formatToParts(new Date(ms)).map((part) => [part.type, part.value]));
  return `${parts['year']}-${parts['month']}-${parts['day']}`;
}

/** A YYYY-MM-DD string that is a real calendar date. */
export function isRealDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** A YYYY-MM month. */
export const isMonth = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

const utc = (date: string): number => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
};
const show = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** A date n days after (or before) another. */
export const addDays = (date: string, n: number): string => show(utc(date) + n * DAY);

/** Whole days from b to a: positive when a is later. */
export const daysBetween = (a: string, b: string): number => Math.round((utc(a) - utc(b)) / DAY);

/**
 * The end of a Manila day: the instant the next one starts, 16:00 UTC on that date (plan 4.3).
 * A missed dose's time is this, worked out from its date, never stored (N12).
 */
export const manilaDayEnd = (date: string): number => utc(date) + 16 * 3_600_000;

/** Every date in a month, in order. */
export function monthDays(month: string): string[] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

/** The month a date falls in. */
export const monthOf = (date: string): string => date.slice(0, 7);
