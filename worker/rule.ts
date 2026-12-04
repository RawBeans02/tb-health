// The "needs a check-in" rule (MY-CARE-PLAN 4): one pure function, called only by the Worker when
// it answers a health worker's list and record (5.3, phase D's D5). Nothing stores its result;
// `now` comes in, so the status moves on at Manila midnight with no write, and tests set the clock.
//
// It ports the prototype's rule (design/v8/tbph-care.js status() and reason()) where the plan
// agrees, and follows the plan where it doesn't (4.3, 13.8): a day's doses follow that day's
// medicines and stage (worker/record.ts), and every comparison is between instants, never dates,
// so a check-in clears only what happened before it (examples A to C, H).
//
// [REVIEW]: the rule as a whole (C4), its windows and count (worker/labels.ts: RULE_DAYS,
// RULE_MISSED, FLAG_DAYS, COMPLAINT_DAYS; C8, C10), the flagged list (FLAGGED, C1), and applying it
// at every stage but screening, testing and done (C12, C19). The browser never gets this file or
// the flagged list (plan 2.4, B17; phase D's D12 checks dist/).
import { COMPLAINT_DAYS, FEELINGS, FLAG_DAYS, FLAGGED, RULE_DAYS, RULE_MISSED, type Feeling } from './labels.ts';
import { days, stageOn, type DoseTime, type Mark, type StageRow } from './record.ts';
import { addDays, manilaDate, manilaDayEnd } from './time.ts';

/** One save of How I feel. A later save for the same day supersedes it (0005 feelings). */
export interface FeelingEntry {
  feel_on: string;
  recorded_at: number;
  superseded_at: number | null;
  items: readonly Feeling[];
}

/** One patient's history, as the rule needs it (plan 4.1). */
export interface RuleHistory {
  stages: readonly StageRow[];
  times: readonly DoseTime[];
  marks: readonly Mark[];
  /** Every save of the last COMPLAINT_DAYS days, superseded ones included: the flag walk needs them. */
  feelings: readonly FeelingEntry[];
  /** The latest check_ins.contacted_at, or null (plan 4.3). */
  lastCheckIn: number | null;
}

export type RuleStatus = 'check' | 'ok' | 'new' | 'done';

export interface RuleAnswer {
  /** What a health worker sees first (plan 4.3; tbph-care.js status()). */
  status: RuleStatus;
  /** Whether a condition holds with no check-in after it, worked out at every stage, as the prototype's reason().open is. */
  open: boolean;
  reasons: {
    /** The missed days in W, oldest first: their count is "Missed {n} of the last 7 days". */
    missed: string[];
    /** Whether the missed days hold the rule open: enough of them, the last after the last check-in (G2-9). */
    missedOpen: boolean;
    /**
     * Each flagged complaint that counts, by day: the instant it was first saved and stayed, and
     * whether it holds the rule open, with no check-in after it (G2-9).
     */
    flags: { item: Feeling; on: string; at: number; open: boolean }[];
    /** Every complaint but "I feel fine" in the current entries of the last COMPLAINT_DAYS days, in FEELINGS order ("Reported a problem"). */
    complaints: Feeling[];
    lastCheckIn: number | null;
  };
}

/** The first date of a window of n Manila dates ending today. */
const since = (today: string, n: number): string => addDays(today, -(n - 1));

/** A day's saves, oldest first, up to and including the current one; none if every save was superseded. */
function daySaves(feelings: readonly FeelingEntry[], date: string): FeelingEntry[] {
  const saves = feelings.filter((f) => f.feel_on === date).sort((a, b) => a.recorded_at - b.recorded_at);
  const current = saves.findIndex((f) => f.superseded_at === null);
  return current < 0 ? [] : saves.slice(0, current + 1);
}

/**
 * When a flagged item happened on a day (plan 4.3): the save where it appeared and stayed in every
 * save since, up to the current one. A save that drops it resets it, so removing and adding it back
 * raises it again (C11), while a save that only edits the note doesn't. Null if the current save
 * doesn't have it.
 */
function flaggedAt(saves: readonly FeelingEntry[], item: Feeling): number | null {
  let at: number | null = null;
  for (const save of saves) {
    if (!save.items.includes(item)) at = null;
    else if (at === null) at = save.recorded_at;
  }
  return at;
}

export function needsCheckIn(history: RuleHistory, now: number): RuleAnswer {
  const today = manilaDate(now);
  const { lastCheckIn } = history;
  // "After" is strictly later (plan 4.2): a check-in at the same instant doesn't clear.
  const clearedAfter = (instant: number) => lastCheckIn !== null && lastCheckIn > instant;

  // Missed: at least RULE_MISSED missed days in W. Today is never missed while it's open, and a
  // missed day happens at its end, so a check-in during that day can't clear it (example C).
  const missed = days(history.stages, history.times, history.marks, since(today, RULE_DAYS), today, today)
    .filter((day) => day.state === 'missed')
    .map((day) => day.date);
  const missedAt = missed.length ? Math.max(...missed.map(manilaDayEnd)) : null;
  const missedOpen = missed.length >= RULE_MISSED && missedAt !== null && !clearedAfter(missedAt);

  // Flagged: an item on FLAGGED in a day's current save, for a day in the flag window.
  const flags: RuleAnswer['reasons']['flags'] = [];
  for (let date = since(today, FLAG_DAYS); date <= today; date = addDays(date, 1)) {
    const saves = daySaves(history.feelings, date);
    for (const item of FLAGGED) {
      const at = flaggedAt(saves, item);
      if (at !== null) flags.push({ item, on: date, at, open: !clearedAfter(at) });
    }
  }
  const flagAt = flags.length ? Math.max(...flags.map((flag) => flag.at)) : null;
  const flagOpen = flagAt !== null && !clearedAfter(flagAt);

  // The complaints of the last COMPLAINT_DAYS days, from each day's current save.
  const reported = new Set<Feeling>();
  for (let date = since(today, COMPLAINT_DAYS); date <= today; date = addDays(date, 1)) {
    const current = daySaves(history.feelings, date).at(-1);
    for (const item of current?.items ?? []) if (item !== 'fine') reported.add(item);
  }
  const complaints = FEELINGS.filter((item) => reported.has(item));

  const open = missedOpen || flagOpen;
  // The prototype's status(): the rule isn't applied in screening or testing (C12), nor once
  // treatment is completed. With no stage yet (D3), it is applied, as the prototype does (DB16).
  const stage = stageOn(history.stages, today);
  const status: RuleStatus = stage === 'done' ? 'done' : stage === 'screening' || stage === 'testing' ? 'new' : open ? 'check' : 'ok';
  return { status, open, reasons: { missed, missedOpen, flags, complaints, lastCheckIn } };
}
