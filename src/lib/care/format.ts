// My care's dates, times and the month view's arithmetic (MyCare.dc.html:364-368, :403-418;
// the plan's C8 and B16). Pure, so tests/unit/care-format.test.ts runs them.
// - A calendar date (YYYY-MM-DD) is a day, not an instant: formatted in UTC, so no time zone moves it.
// - An instant (ISO 8601 UTC from the API) is shown in Asia/Manila, the record's time zone (B16).
// - Times keep "AM"/"PM" in both languages, as the prototype writes them.
import type { Lang } from '../i18n.ts';

const LOCALE: Record<Lang, string> = { en: 'en-PH', fil: 'fil-PH' };

/** YYYY-MM-DD as a Date at UTC midnight. */
const day = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

const format = (iso: string, lang: Lang, options: Intl.DateTimeFormatOptions): string =>
  iso ? new Intl.DateTimeFormat(LOCALE[lang], { ...options, timeZone: 'UTC' }).format(day(iso)) : '';

/** "Nov 23, 2026" (en-PH, the design's locale): records, weights, questions (MC:366). */
export const fmtDate = (iso: string, lang: Lang): string => format(iso, lang, { day: 'numeric', month: 'short', year: 'numeric' });

/** "Monday, November 23": today's line, the next visit, the missed day (MC:449, :455, :462). */
export const fmtLong = (iso: string, lang: Lang): string => format(iso, lang, { weekday: 'long', day: 'numeric', month: 'long' });

/** "November 2026": the month view's title (MC:456). */
export const fmtMonth = (ym: string, lang: Lang): string => format(`${ym}-01`, lang, { month: 'long', year: 'numeric' });

/** The next visit's date block (MC:455): the day of the month, and the month's short name. */
export const fmtDayOfMonth = (iso: string): string => String(Number(iso.slice(8, 10)));
export const fmtMonthShort = (iso: string, lang: Lang): string => format(iso, lang, { month: 'short' });

/** "06:00" → "6:00 AM", "13:30" → "1:30 PM", in both languages (MC:368). */
export function fmtTime(hhmm: string): string {
  const [h, m] = hhmm.split(':');
  if (m === undefined) return hhmm;
  const hour = Number(h);
  return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
}

/** An instant's time of day in Manila, as fmtTime writes it: when a dose was marked (B16). */
export function fmtInstantTime(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Manila' }).formatToParts(new Date(iso));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return fmtTime(`${part('hour')}:${part('minute')}`);
}

/** An instant's date in Manila, YYYY-MM-DD: when a question was asked or answered (B16). */
export function manilaDate(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Manila' }).formatToParts(new Date(iso));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** YYYY-MM plus n months. */
export function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number);
  const k = y * 12 + (m - 1) + n;
  return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`;
}

/** A day's state as the API gives it (worker/record.ts DayState). */
export type DayState = 'taken' | 'missed' | 'today' | 'none';

/** A cell of the month view: the design's data-s codes (theme.css .c-day), b for a blank before the 1st. */
export interface Cell {
  n: string;
  s: '1' | '0' | 't' | 'x' | 'b';
  today: boolean;
}

const CODE: Record<DayState, Cell['s']> = { taken: '1', missed: '0', today: 't', none: 'x' };

/** The month's cells, Sunday first, with blanks before the 1st (MC:409-410). */
export function monthCells(ym: string, days: readonly { date: string; state: DayState }[], today: string): Cell[] {
  const blanks = day(`${ym}-01`).getUTCDay();
  return [
    ...Array.from({ length: blanks }, (): Cell => ({ n: '', s: 'b', today: false })),
    ...days.map((d): Cell => ({ n: String(Number(d.date.slice(8, 10))), s: CODE[d.state], today: d.date === today })),
  ];
}

/**
 * The stage strip (MC:142-144): each step done, current or to come, and whether the line before it
 * is drawn. With no stage yet (D3, -1) every step is to come and no line is drawn.
 */
export function stripSteps(index: number, count: number): { state: 'done' | 'cur' | 'todo'; line: boolean }[] {
  return Array.from({ length: count }, (_, n) => ({ state: n < index ? 'done' : n === index ? 'cur' : 'todo', line: n > 0 && n <= index }));
}

/** monthSum's numbers (MC:411, :457): days all taken and days missed. Today, unfinished, is neither. */
export function monthCounts(days: readonly { state: DayState }[]): { full: number; missed: number } {
  return { full: days.filter((d) => d.state === 'taken').length, missed: days.filter((d) => d.state === 'missed').length };
}

/**
 * The weight trend's bars (MC:446-447): the last six weights, oldest first, each 35% to 100% of
 * the box between the lowest and the highest, or 70% when they're all the same.
 */
export function weightBars(newestFirst: readonly { kg: number }[]): string[] {
  const shown = newestFirst.slice(0, 6).reverse();
  const kgs = shown.map((w) => w.kg);
  const min = Math.min(...kgs);
  const max = Math.max(...kgs);
  return shown.map((w) => `${(max > min ? 35 + (65 * (w.kg - min)) / (max - min) : 70).toFixed(0)}%`);
}

/** The change since the first weight, to a tenth of a kilo (MC:445; B2 measures it from weight_first). */
export const weightChange = (now: number, first: number): number => Math.round((now - first) * 10) / 10 || 0;
