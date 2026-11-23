// What was due, taken and missed on each day, from the record's history (MY-CARE-PLAN 4.3, 5.3).
// Pure: rows and "today" in, values out, so the unit tests can set any history, and phase D's
// "needs a check-in" rule (worker/rule.ts) reuses it (plan 4.1). Ported from the design's rules
// (design/v8/tbph-care.js) where the plan agrees with them. Where it doesn't, the plan wins: a
// day's due doses follow that day's stage and medicines, never today's (4.3, 13.8), so a past
// day never changes. All dates are Manila dates (worker/time.ts).
import { FLAGGED, WINDOW_DAYS, type Feeling, type Stage } from './labels.ts';
import { addDays, daysBetween } from './time.ts';

export interface StageRow {
  stage: Stage;
  effective_on: string;
  created_at: number;
}

/** One time of day of one medicine, with the medicine's dates. */
export interface DoseTime {
  time_id: string;
  medicine_id: string;
  time_of_day: string;
  starts_on: string;
  ends_on: string | null;
}

/** A live mark: "taken" on a day, not undone. */
export interface Mark {
  medicine_time_id: string;
  dose_on: string;
  taken_at: number;
}

export type DayState = 'taken' | 'missed' | 'today' | 'none';

/** The stage in force on a date: the latest change effective that day or before, or none yet (D3). */
export function stageOn(history: readonly StageRow[], date: string): Stage | null {
  let stage: Stage | null = null;
  let best: StageRow | null = null;
  for (const row of history) {
    if (row.effective_on > date) continue;
    if (!best || row.effective_on > best.effective_on || (row.effective_on === best.effective_on && row.created_at >= best.created_at)) {
      best = row;
      stage = row.stage;
    }
  }
  return stage;
}

/**
 * The doses due on a date: every time of every medicine that has started and not ended by then,
 * unless treatment was completed by then ('done'), when none is (plan 4.3). In screening or
 * testing, entered medicines are still due (C12, open).
 */
export function dueOn<T extends DoseTime>(history: readonly StageRow[], times: readonly T[], date: string): T[] {
  if (stageOn(history, date) === 'done') return [];
  return times.filter((time) => time.starts_on <= date && (time.ends_on === null || time.ends_on >= date)).sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));
}

/** The due doses marked taken that day. Marks only count for times due that day (B28). */
export function takenOn(due: readonly DoseTime[], marks: readonly Mark[], date: string): number {
  const ids = new Set(due.map((time) => time.time_id));
  return new Set(marks.filter((mark) => mark.dose_on === date && ids.has(mark.medicine_time_id)).map((mark) => mark.medicine_time_id)).size;
}

/**
 * A day's state (plan 5.3 GET /care/month): a day after today, or one with nothing due, is
 * 'none'; all due doses taken is 'taken'; today, still open, is 'today'; any other past day
 * with a dose not taken is 'missed' (plan 4.3: one missed dose makes the day missed, C13 open).
 */
export function dayState(date: string, today: string, due: number, taken: number): DayState {
  if (date > today || due === 0) return 'none';
  if (taken >= due) return 'taken';
  return date === today ? 'today' : 'missed';
}

/** Each day from one date to another, inclusive, with its due, taken and state. A future day has due 0, as the design has it. */
export function days(history: readonly StageRow[], times: readonly DoseTime[], marks: readonly Mark[], from: string, to: string, today: string) {
  const out: { date: string; due: number; taken: number; state: DayState }[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const due = date > today ? [] : dueOn(history, times, date);
    const taken = takenOn(due, marks, date);
    out.push({ date, due: due.length, taken, state: dayState(date, today, due.length, taken) });
  }
  return out;
}

/** The first day of the window of plan 4.3 and 5.3: the 7 Manila dates ending today. */
export const windowStart = (today: string): string => addDays(today, -(WINDOW_DAYS - 1));

/**
 * The newest missed day in the window with no reason given yet, or null (plan 5.3 GET /care;
 * design MyCare.dc.html's "Why did you miss" card).
 */
export function newestUnexplainedMissed(history: readonly StageRow[], times: readonly DoseTime[], marks: readonly Mark[], explained: ReadonlySet<string>, today: string): string | null {
  const window = days(history, times, marks, windowStart(today), today, today);
  for (let i = window.length - 1; i >= 0; i--) {
    const day = window[i];
    if (day && day.state === 'missed' && !explained.has(day.date)) return day.date;
  }
  return null;
}

/** Whether a date can be given a missed-dose reason: a missed day in the window (plan 5.3). */
export function canExplain(history: readonly StageRow[], times: readonly DoseTime[], marks: readonly Mark[], date: string, today: string): boolean {
  if (date < windowStart(today) || date >= today) return false;
  const due = dueOn(history, times, date);
  return dayState(date, today, due.length, takenOn(due, marks, date)) === 'missed';
}

export interface Progress {
  /** Day of treatment, 1 to total. */
  day: number;
  total: number;
  /** Month of treatment, 1 to months. */
  month: number;
  months: number;
  /** Percent through, 0 to 100. */
  pct: number;
}

/**
 * How far through treatment (design tbph-care.js progress()): 30-day months against the
 * planned length (C16 open). None before treatment has a start date.
 */
export function progress(startOn: string | null, plannedMonths: number, today: string): Progress | null {
  if (!startOn) return null;
  const total = plannedMonths * 30;
  const day = Math.min(total, Math.max(1, daysBetween(today, startOn) + 1));
  const month = Math.min(plannedMonths, Math.floor((day - 1) / 30) + 1);
  return { day, total, month, months: plannedMonths, pct: Math.round((day / total) * 100) };
}

/** Whether a day's complaints include a flagged one: worked out when read, from labels.ts (0005). */
export const flagged = (items: readonly Feeling[]): boolean => items.some((item) => FLAGGED.includes(item));
