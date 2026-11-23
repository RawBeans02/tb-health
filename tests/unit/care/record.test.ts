// Due, taken and missed from the record's history (MY-CARE-PLAN 4.3, 4.5, 8.1): medicines added
// and ended, stage changes, two doses a day, and the invariant that nothing done today changes a
// past day. Made-up records only.
import { describe, expect, it } from 'vitest';
import { canExplain, dayState, days, dueOn, flagged, newestUnexplainedMissed, progress, stageOn, takenOn, windowStart, type DoseTime, type Mark, type StageRow } from '../../../worker/record.ts';

const TODAY = '2026-11-20';
const stage = (s: StageRow['stage'], on: string, at = 0): StageRow => ({ stage: s, effective_on: on, created_at: at });
const time = (id: string, at: string, starts: string, ends: string | null = null): DoseTime => ({ time_id: id, medicine_id: `m-${id}`, time_of_day: at, starts_on: starts, ends_on: ends });
const mark = (id: string, on: string): Mark => ({ medicine_time_id: id, dose_on: on, taken_at: 0 });

describe('the stage on a day (4.3)', () => {
  it('is the latest change effective by then; none before the first (D3)', () => {
    const history = [stage('testing', '2026-11-01', 1), stage('intensive', '2026-11-10', 2), stage('continuation', '2026-11-10', 3)];
    expect(stageOn(history, '2026-10-31')).toBeNull();
    expect(stageOn(history, '2026-11-05')).toBe('testing');
    expect(stageOn(history, '2026-11-10')).toBe('continuation');
  });
});

describe('due, taken and the day state (4.3)', () => {
  const morning = time('t1', '07:00', '2026-11-10');
  const evening = time('t2', '19:00', '2026-11-15', '2026-11-18');

  it('counts the times of medicines started and not ended that day, sorted by time', () => {
    expect(dueOn([], [evening, morning], '2026-11-09')).toEqual([]);
    expect(dueOn([], [evening, morning], '2026-11-16').map((t) => t.time_id)).toEqual(['t1', 't2']);
    expect(dueOn([], [evening, morning], '2026-11-18')).toHaveLength(2);
    expect(dueOn([], [evening, morning], '2026-11-19')).toHaveLength(1);
  });

  it('has nothing due once treatment is completed, from that day on', () => {
    const history = [stage('intensive', '2026-11-10'), stage('done', '2026-11-19')];
    expect(dueOn(history, [morning], '2026-11-18')).toHaveLength(1);
    expect(dueOn(history, [morning], '2026-11-19')).toEqual([]);
  });

  it('counts marks only for times due that day, once each', () => {
    const due = dueOn([], [morning, evening], '2026-11-16');
    expect(takenOn(due, [mark('t1', '2026-11-16'), mark('t1', '2026-11-16'), mark('t9', '2026-11-16'), mark('t2', '2026-11-15')], '2026-11-16')).toBe(1);
  });

  it("names a day: none ahead or with nothing due, taken, today while it's open, else missed (one missed dose is enough, C13)", () => {
    expect(dayState('2026-11-21', TODAY, 1, 0)).toBe('none');
    expect(dayState('2026-11-19', TODAY, 0, 0)).toBe('none');
    expect(dayState('2026-11-19', TODAY, 2, 2)).toBe('taken');
    expect(dayState(TODAY, TODAY, 2, 1)).toBe('today');
    expect(dayState('2026-11-19', TODAY, 2, 1)).toBe('missed');
  });

  it("gives a future day nothing due, as the design's month view does", () => {
    const month = days([], [morning], [], '2026-11-19', '2026-11-21', TODAY);
    expect(month.map((d) => [d.date, d.due, d.state])).toEqual([
      ['2026-11-19', 1, 'missed'],
      ['2026-11-20', 1, 'today'],
      ['2026-11-21', 0, 'none'],
    ]);
  });
});

describe('a missed day to explain (5.3)', () => {
  const morning = time('t1', '07:00', '2026-11-01');
  const marks = ['2026-11-14', '2026-11-16', '2026-11-18'].map((d) => mark('t1', d));

  it('is the newest missed day of the 7 ending today that has no reason yet', () => {
    expect(windowStart(TODAY)).toBe('2026-11-14');
    expect(newestUnexplainedMissed([], [morning], marks, new Set(), TODAY)).toBe('2026-11-19');
    expect(newestUnexplainedMissed([], [morning], marks, new Set(['2026-11-19']), TODAY)).toBe('2026-11-17');
    expect(newestUnexplainedMissed([], [morning], marks, new Set(['2026-11-19', '2026-11-17', '2026-11-15']), TODAY)).toBeNull();
  });

  it('can be explained only within the window, and only if it was missed', () => {
    expect(canExplain([], [morning], marks, '2026-11-19', TODAY)).toBe(true);
    expect(canExplain([], [morning], marks, '2026-11-18', TODAY)).toBe(false);
    expect(canExplain([], [morning], marks, '2026-11-13', TODAY)).toBe(false);
    expect(canExplain([], [morning], marks, TODAY, TODAY)).toBe(false);
  });
});

describe('progress and flags', () => {
  it('counts 30-day months against the planned length; none before a start (C16)', () => {
    expect(progress(null, 6, TODAY)).toBeNull();
    expect(progress('2026-11-20', 6, TODAY)).toEqual({ day: 1, total: 180, month: 1, months: 6, pct: 1 });
    expect(progress('2026-09-21', 6, TODAY)).toEqual({ day: 61, total: 180, month: 3, months: 6, pct: 34 });
    expect(progress('2025-01-01', 6, TODAY)).toEqual({ day: 180, total: 180, month: 6, months: 6, pct: 100 });
  });

  it('flags a day with a flagged complaint [REVIEW]', () => {
    expect(flagged(['nausea', 'rash'])).toBe(false);
    expect(flagged(['nausea', 'yellow'])).toBe(true);
  });
});

describe("today's changes never change a past day (4.5)", () => {
  it('adding a medicine today, ending one today, or completing treatment today leaves every past day as it was', () => {
    const before = [time('t1', '07:00', '2026-11-01')];
    const marks = [mark('t1', '2026-11-15')];
    const past = (history: StageRow[], times: DoseTime[]) => days(history, times, marks, '2026-11-10', '2026-11-19', TODAY);
    const baseline = past([stage('intensive', '2026-11-01')], before);
    expect(past([stage('intensive', '2026-11-01')], [...before, time('t2', '19:00', TODAY)])).toEqual(baseline);
    expect(past([stage('intensive', '2026-11-01')], [time('t1', '07:00', '2026-11-01', TODAY)])).toEqual(baseline);
    expect(past([stage('intensive', '2026-11-01'), stage('done', TODAY, 9)], before)).toEqual(baseline);
  });
});
