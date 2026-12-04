// The "needs a check-in" rule (MY-CARE-PLAN 4.4, 4.5; phase D's D1): the worked examples A to H,
// the flag walk, the stages, today's changes never moving a past day, and random histories
// checked against a slow version written from section 4.3 alone. Made-up records only; times are
// Manila, as the plan's examples give them.
import { describe, expect, it } from 'vitest';
import { FEELINGS, FLAGGED, STAGES, type Feeling, type Stage } from '../../../worker/labels.ts';
import type { DoseTime, Mark, StageRow } from '../../../worker/record.ts';
import { needsCheckIn, type FeelingEntry, type RuleHistory } from '../../../worker/rule.ts';

/** A Manila wall-clock time as an instant (Manila is UTC+8). */
const at = (date: string, hh: number, mm = 0): number => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d, hh - 8, mm);
};
const next = (date: string, n = 1): string => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const DOSE: DoseTime = { time_id: 't1', medicine_id: 'm1', time_of_day: '07:00', starts_on: '2026-10-01', ends_on: null };
const stage = (s: Stage, on = '2026-10-01', created = 0): StageRow => ({ stage: s, effective_on: on, created_at: created });

/** One medicine, one dose a day, stage continuation (plan 4.4): every day before `today` taken except `missed`. */
function history(today: string, options: { missed?: string[]; feelings?: FeelingEntry[]; lastCheckIn?: number | null; stages?: StageRow[]; times?: DoseTime[] } = {}): RuleHistory {
  const marks: Mark[] = [];
  for (let date = '2026-10-01'; date < today; date = next(date)) {
    if (!options.missed?.includes(date)) marks.push({ medicine_time_id: 't1', dose_on: date, taken_at: at(date, 7) });
  }
  return {
    stages: options.stages ?? [stage('continuation')],
    times: options.times ?? [DOSE],
    marks,
    feelings: options.feelings ?? [],
    lastCheckIn: options.lastCheckIn ?? null,
  };
}

/** One save of How I feel; `until` is when a later save superseded it. */
const feel = (on: string, recorded: number, items: Feeling[], until: number | null = null): FeelingEntry => ({ feel_on: on, recorded_at: recorded, superseded_at: until, items });

describe('the worked examples (plan 4.4)', () => {
  it('A: a complaint after a morning check-in needs a check-in (the prototype compared dates)', () => {
    const h = history('2026-11-17', { lastCheckIn: at('2026-11-17', 9), feelings: [feel('2026-11-17', at('2026-11-17', 15), ['yellow'])] });
    const answer = needsCheckIn(h, at('2026-11-17', 18));
    expect(answer.status).toBe('check');
    expect(answer.reasons.flags).toEqual([{ item: 'yellow', on: '2026-11-17', at: at('2026-11-17', 15), open: true }]);
  });

  it('B: across midnight, a check-in after the complaint clears it; reversed, it does not', () => {
    const cleared = history('2026-11-18', { feelings: [feel('2026-11-17', at('2026-11-17', 23, 50), ['vision'])], lastCheckIn: at('2026-11-18', 0, 10) });
    expect(needsCheckIn(cleared, at('2026-11-18', 9)).status).toBe('ok');
    const reversed = history('2026-11-18', { lastCheckIn: at('2026-11-17', 23, 50), feelings: [feel('2026-11-18', at('2026-11-18', 0, 10), ['vision'])] });
    expect(needsCheckIn(reversed, at('2026-11-18', 9)).status).toBe('check');
  });

  it("C: a check-in during a day that later counts as missed doesn't clear it", () => {
    const h = history('2026-11-17', { missed: ['2026-11-14', '2026-11-16'], lastCheckIn: at('2026-11-16', 10) });
    const answer = needsCheckIn(h, at('2026-11-17', 9));
    expect(answer.reasons.missed).toEqual(['2026-11-14', '2026-11-16']);
    expect(answer.status).toBe('check');
  });

  it('D: a flag with no check-in counts for three days, then ages out (C10)', () => {
    const h = (today: string) => history(today, { feelings: [feel('2026-11-16', at('2026-11-16', 8), ['yellow'])] });
    expect(needsCheckIn(h('2026-11-18'), at('2026-11-18', 9)).status).toBe('check');
    const thursday = needsCheckIn(h('2026-11-19'), at('2026-11-19', 9));
    expect(thursday.status).toBe('ok');
    expect(thursday.reasons.flags).toEqual([]);
    // Still among the week's complaints ("Reported a problem").
    expect(thursday.reasons.complaints).toEqual(['yellow']);
  });

  it("E: editing only the note keeps the flag's instant; a new flagged item is new", () => {
    const first = feel('2026-11-17', at('2026-11-17', 8), ['yellow'], at('2026-11-17', 12));
    const noteOnly = history('2026-11-17', { lastCheckIn: at('2026-11-17', 10), feelings: [first, feel('2026-11-17', at('2026-11-17', 12), ['yellow'])] });
    const answer = needsCheckIn(noteOnly, at('2026-11-17', 13));
    expect(answer.status).toBe('ok');
    expect(answer.reasons.flags).toEqual([{ item: 'yellow', on: '2026-11-17', at: at('2026-11-17', 8), open: false }]);
    const added = history('2026-11-17', { lastCheckIn: at('2026-11-17', 10), feelings: [first, feel('2026-11-17', at('2026-11-17', 12), ['yellow', 'vision'])] });
    expect(needsCheckIn(added, at('2026-11-17', 13)).status).toBe('check');
  });

  it("F: the window's edge, under the provisional W (today minus 6 to today; C8)", () => {
    const answer = needsCheckIn(history('2026-11-18', { missed: ['2026-11-11', '2026-11-17'] }), at('2026-11-18', 9));
    expect(answer.reasons.missed).toEqual(['2026-11-17']);
    expect(answer.status).toBe('ok');
  });

  it('G: two in a row raise it by the count alone', () => {
    expect(needsCheckIn(history('2026-11-18', { missed: ['2026-11-16', '2026-11-17'] }), at('2026-11-18', 9)).status).toBe('check');
  });

  it('H: something new after a check-in raises it again', () => {
    const missed = ['2026-11-14', '2026-11-16'];
    const checkIn = at('2026-11-17', 11);
    expect(needsCheckIn(history('2026-11-18', { missed, lastCheckIn: checkIn }), at('2026-11-18', 9)).status).toBe('ok');
    const thursday = needsCheckIn(history('2026-11-19', { missed: [...missed, '2026-11-18'], lastCheckIn: checkIn }), at('2026-11-19', 8));
    expect(thursday.reasons.missed).toEqual(['2026-11-14', '2026-11-16', '2026-11-18']);
    expect(thursday.status).toBe('check');
  });
});

describe('which reasons a check-in has answered (plan 4.3; G2-9)', () => {
  it('(a) missed days before a check-in and a flag after it: the missed days are answered, the flag is open', () => {
    const h = history('2026-11-18', { missed: ['2026-11-14', '2026-11-15'], lastCheckIn: at('2026-11-16', 10), feelings: [feel('2026-11-17', at('2026-11-17', 15), ['yellow'])] });
    const answer = needsCheckIn(h, at('2026-11-18', 9));
    expect([answer.status, answer.open]).toEqual(['check', true]);
    expect(answer.reasons.missed).toEqual(['2026-11-14', '2026-11-15']);
    expect(answer.reasons.missedOpen).toBe(false);
    expect(answer.reasons.flags).toEqual([{ item: 'yellow', on: '2026-11-17', at: at('2026-11-17', 15), open: true }]);
  });

  it('(b) a flag at 09:00, a check-in at 10:00, then two missed days: the missed days are open, the flag is answered', () => {
    const h = history('2026-11-19', { missed: ['2026-11-17', '2026-11-18'], lastCheckIn: at('2026-11-17', 10), feelings: [feel('2026-11-17', at('2026-11-17', 9), ['yellow'])] });
    const answer = needsCheckIn(h, at('2026-11-19', 8));
    expect([answer.status, answer.open]).toEqual(['check', true]);
    expect(answer.reasons.missedOpen).toBe(true);
    expect(answer.reasons.flags).toEqual([{ item: 'yellow', on: '2026-11-17', at: at('2026-11-17', 9), open: false }]);
  });
});

describe('the flag walk (plan 4.3; C11)', () => {
  const today = '2026-11-17';

  it('a removed and re-added item takes the instant it came back', () => {
    const h = history(today, {
      lastCheckIn: at(today, 10),
      feelings: [feel(today, at(today, 8), ['yellow'], at(today, 9)), feel(today, at(today, 9), ['nausea'], at(today, 11)), feel(today, at(today, 11), ['yellow'])],
    });
    const answer = needsCheckIn(h, at(today, 12));
    expect(answer.reasons.flags).toEqual([{ item: 'yellow', on: today, at: at(today, 11), open: true }]);
    expect(answer.status).toBe('check');
  });

  it("an item the current save dropped doesn't count", () => {
    const h = history(today, { feelings: [feel(today, at(today, 8), ['yellow'], at(today, 9)), feel(today, at(today, 9), ['nausea'])] });
    const answer = needsCheckIn(h, at(today, 12));
    expect(answer.reasons.flags).toEqual([]);
    expect(answer.reasons.complaints).toEqual(['nausea']);
    expect(answer.status).toBe('ok');
  });

  it('a check-in at the same instant does not clear: "after" is strictly later (4.2)', () => {
    const h = history(today, { lastCheckIn: at(today, 8), feelings: [feel(today, at(today, 8), ['vision'])] });
    expect(needsCheckIn(h, at(today, 12)).status).toBe('check');
  });

  it('lists the week\'s complaints from current saves, in the list\'s order, without "I feel fine"', () => {
    const h = history(today, {
      feelings: [
        feel('2026-11-10', at('2026-11-10', 8), ['rash']),
        feel('2026-11-11', at('2026-11-11', 8), ['vision', 'nausea']),
        feel('2026-11-15', at('2026-11-15', 8), ['dizzy'], at('2026-11-15', 9)),
        feel('2026-11-15', at('2026-11-15', 9), ['fine']),
        feel(today, at(today, 8), ['joint']),
      ],
    });
    expect(needsCheckIn(h, at(today, 12)).reasons.complaints).toEqual(['nausea', 'joint', 'vision']);
  });
});

describe('the stages (plan 4.3; C12, C19; DB16)', () => {
  const today = '2026-11-17';
  const flaggedToday = [feel(today, at(today, 8), ['yellow'])];

  it('is new in screening or testing, done once completed, and open is still worked out', () => {
    for (const [s, status] of [
      ['screening', 'new'],
      ['testing', 'new'],
      ['done', 'done'],
    ] as const) {
      const answer = needsCheckIn(history(today, { stages: [stage(s)], feelings: flaggedToday }), at(today, 12));
      expect([answer.status, answer.open], s).toEqual([status, true]);
    }
  });

  it('applies the rule in treatment, and with no stage yet (D3)', () => {
    for (const stages of [[stage('intensive')], [stage('continuation')], []]) {
      expect(needsCheckIn(history(today, { stages, feelings: flaggedToday }), at(today, 12)).status).toBe('check');
    }
  });

  it('follows the stage of today, not a later change', () => {
    const stages = [stage('testing'), stage('intensive', '2026-11-20', 1)];
    expect(needsCheckIn(history(today, { stages, feelings: flaggedToday }), at(today, 12)).status).toBe('new');
  });
});

describe("today's changes never change a past day (plan 4.5)", () => {
  it('adding a medicine today, ending one today, or completing treatment today leaves the missed days as they were', () => {
    const today = '2026-11-18';
    const missed = ['2026-11-13', '2026-11-16'];
    const base = needsCheckIn(history(today, { missed }), at(today, 9));
    expect(base.reasons.missed).toEqual(missed);
    const added = needsCheckIn(history(today, { missed, times: [DOSE, { ...DOSE, time_id: 't2', medicine_id: 'm2', starts_on: today }] }), at(today, 9));
    const ended = needsCheckIn(history(today, { missed, times: [{ ...DOSE, ends_on: today }] }), at(today, 9));
    const done = needsCheckIn(history(today, { missed, stages: [stage('continuation'), stage('done', today, 1)] }), at(today, 9));
    expect([added.reasons.missed, ended.reasons.missed, done.reasons.missed]).toEqual([missed, missed, missed]);
    expect(done.status).toBe('done');
  });
});

/** The rule written again from plan 4.3 alone, the slow and obvious way, for the property test. */
function slowRule(h: RuleHistory, now: number) {
  const manila = (ms: number) => new Date(ms + 8 * 3_600_000).toISOString().slice(0, 10);
  const dayEnd = (date: string) => Date.parse(`${date}T16:00:00Z`);
  const today = manila(now);
  const stageAt = (date: string): Stage | null => {
    const rows = h.stages.filter((row) => row.effective_on <= date);
    rows.sort((a, b) => (a.effective_on === b.effective_on ? a.created_at - b.created_at : a.effective_on < b.effective_on ? -1 : 1));
    return rows.length ? rows[rows.length - 1]!.stage : null;
  };
  const isMissed = (date: string) => {
    if (date >= today || stageAt(date) === 'done') return false;
    const due = h.times.filter((t) => t.starts_on <= date && (t.ends_on === null || t.ends_on >= date));
    const taken = due.filter((t) => h.marks.some((m) => m.dose_on === date && m.medicine_time_id === t.time_id));
    return due.length > 0 && taken.length < due.length;
  };
  const dates = (n: number) => Array.from({ length: n }, (_, i) => next(today, i - (n - 1)));
  const missed = dates(7).filter(isMissed);
  const missedInstant = Math.max(-Infinity, ...missed.map(dayEnd));
  // Each flagged item in a day's current save: walk back from it while the earlier saves still have it.
  let flagInstant = -Infinity;
  for (const date of dates(3)) {
    const saves = h.feelings.filter((f) => f.feel_on === date).sort((a, b) => a.recorded_at - b.recorded_at);
    const current = saves.findIndex((f) => f.superseded_at === null);
    if (current < 0) continue;
    for (const item of FLAGGED) {
      if (!saves[current]!.items.includes(item)) continue;
      let first = current;
      while (first > 0 && saves[first - 1]!.items.includes(item)) first--;
      flagInstant = Math.max(flagInstant, saves[first]!.recorded_at);
    }
  }
  const before = (instant: number) => h.lastCheckIn === null || h.lastCheckIn <= instant;
  const open = (missed.length >= 2 && before(missedInstant)) || (flagInstant > -Infinity && before(flagInstant));
  const s = stageAt(today);
  const status = s === 'done' ? 'done' : s === 'screening' || s === 'testing' ? 'new' : open ? 'check' : 'ok';
  return { status, open, missed };
}

/** mulberry32: a fixed-seed generator, so a failing case can be found again (no dependency). */
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

describe('random 30-day histories against the slow version (plan 4.5)', () => {
  it('agrees on the status, whether it is open, and the missed days', () => {
    const rand = random(20261123);
    const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;
    const today = '2026-11-18';
    const day = (n: number) => next(today, -n);
    for (let run = 0; run < 400; run++) {
      const times: DoseTime[] = Array.from({ length: 1 + Math.floor(rand() * 2) }, (_, i) => ({
        time_id: `t${i}`,
        medicine_id: `m${i}`,
        time_of_day: i ? '19:00' : '07:00',
        starts_on: day(Math.floor(rand() * 30)),
        ends_on: rand() < 0.3 ? day(Math.floor(rand() * 10)) : null,
      }));
      const stages: StageRow[] = Array.from({ length: Math.floor(rand() * 3) }, (_, i) => stage(pick(STAGES), day(Math.floor(rand() * 30)), i));
      const marks: Mark[] = [];
      for (let n = 30; n >= 0; n--) for (const t of times) if (rand() < 0.75) marks.push({ medicine_time_id: t.time_id, dose_on: day(n), taken_at: 0 });
      const feelings: FeelingEntry[] = [];
      for (let n = 0; n < 7; n++) {
        const saves = Math.floor(rand() * 3);
        const instants = Array.from({ length: saves }, () => at(day(n), Math.floor(rand() * 24), Math.floor(rand() * 60))).sort((a, b) => a - b);
        instants.forEach((recorded, i) => {
          const items = FEELINGS.filter(() => rand() < 0.25);
          feelings.push(feel(day(n), recorded, items.length ? items : ['fine'], i < saves - 1 ? instants[i + 1]! : null));
        });
      }
      const lastCheckIn = rand() < 0.3 ? null : at(day(Math.floor(rand() * 10)), Math.floor(rand() * 24), Math.floor(rand() * 60));
      const now = at(today, Math.floor(rand() * 24), Math.floor(rand() * 60));
      const h: RuleHistory = { stages, times, marks, feelings, lastCheckIn };
      const answer = needsCheckIn(h, now);
      expect({ status: answer.status, open: answer.open, missed: answer.reasons.missed }, `run ${run}`).toEqual(slowRule(h, now));
    }
  });
});
