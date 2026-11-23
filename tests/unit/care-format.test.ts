// My care's dates, times and month arithmetic (src/lib/care/format.ts; MyCare.dc.html:364-368,
// :403-418; B16). Calendar dates are days in UTC; instants are shown in Manila.
import { describe, expect, it } from 'vitest';
import { addMonths, fmtDate, fmtDayOfMonth, fmtInstantTime, fmtLong, fmtMonth, fmtMonthShort, fmtTime, manilaDate, monthCells, monthCounts, stripSteps, weightBars, weightChange } from '../../src/lib/care/format.ts';

describe("dates in the design's locale, en-PH and fil-PH (MC:364-367)", () => {
  it('formats a calendar date the same wherever the phone is', () => {
    expect(fmtDate('2026-11-23', 'en')).toBe('Nov 23, 2026');
    expect(fmtDate('2026-11-23', 'fil')).toBe('Nob 23, 2026');
    expect(fmtLong('2026-11-23', 'en')).toBe('Monday, November 23');
    expect(fmtLong('2026-11-23', 'fil')).toBe('Lunes, Nobyembre 23');
    expect(fmtMonth('2026-11', 'en')).toBe('November 2026');
    expect(fmtMonthShort('2026-11-23', 'fil')).toBe('Nob');
    expect(fmtDayOfMonth('2026-11-03')).toBe('3');
    expect(fmtDate('', 'en')).toBe('');
  });

  it('keeps AM and PM in both languages (MC:368)', () => {
    expect(['06:00', '00:30', '12:00', '13:45', '23:59'].map(fmtTime)).toEqual(['6:00 AM', '12:30 AM', '12:00 PM', '1:45 PM', '11:59 PM']);
  });

  it("shows an instant in Manila's time, whatever the phone's zone (B16)", () => {
    expect(fmtInstantTime('2026-11-22T22:05:00.000Z')).toBe('6:05 AM');
    expect(manilaDate('2026-11-22T16:00:00.000Z')).toBe('2026-11-23');
    expect(manilaDate('2026-11-22T15:59:59.000Z')).toBe('2026-11-22');
  });
});

describe('the month view (MC:403-418)', () => {
  it('steps months across years', () => {
    expect(addMonths('2026-11', 1)).toBe('2026-12');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-12', 13)).toBe('2028-01');
  });

  it("starts on Sunday, with blanks before the 1st, and marks each day with the design's code", () => {
    // 1 December 2026 is a Tuesday: two blanks.
    const days = [
      { date: '2026-12-01', state: 'taken' as const },
      { date: '2026-12-02', state: 'missed' as const },
      { date: '2026-12-03', state: 'today' as const },
      { date: '2026-12-04', state: 'none' as const },
    ];
    expect(monthCells('2026-12', days, '2026-12-03')).toEqual([
      { n: '', s: 'b', today: false },
      { n: '', s: 'b', today: false },
      { n: '1', s: '1', today: false },
      { n: '2', s: '0', today: false },
      { n: '3', s: 't', today: true },
      { n: '4', s: 'x', today: false },
    ]);
    // 1 November 2026 is a Sunday: none.
    expect(monthCells('2026-11', [{ date: '2026-11-01', state: 'none' }], '2026-11-23')[0]).toEqual({ n: '1', s: 'x', today: false });
  });

  it('counts days all taken and days missed; today, unfinished, is neither (monthSum)', () => {
    expect(monthCounts([{ state: 'taken' }, { state: 'taken' }, { state: 'missed' }, { state: 'today' }, { state: 'none' }])).toEqual({ full: 2, missed: 1 });
  });
});

describe('the stage strip (MC:142-144; D3)', () => {
  it('marks the steps before the stage done, the stage current, and draws the line up to it', () => {
    expect(stripSteps(2, 5)).toEqual([
      { state: 'done', line: false },
      { state: 'done', line: true },
      { state: 'cur', line: true },
      { state: 'todo', line: false },
      { state: 'todo', line: false },
    ]);
    expect(stripSteps(4, 5).map((s) => s.state)).toEqual(['done', 'done', 'done', 'done', 'cur']);
  });

  it('with no stage yet (D3), every step is to come and no line is drawn', () => {
    expect(stripSteps(-1, 5)).toEqual(Array.from({ length: 5 }, () => ({ state: 'todo', line: false })));
  });
});

describe('the weight card (MC:444-447; B2)', () => {
  it('draws the last six weights, oldest first, from 35% to 100%, or 70% when all are the same', () => {
    expect(weightBars([{ kg: 55 }, { kg: 54 }, { kg: 53 }])).toEqual(['35%', '68%', '100%']);
    expect(weightBars([{ kg: 50 }, { kg: 50 }])).toEqual(['70%', '70%']);
    expect(weightBars(Array.from({ length: 8 }, (_, i) => ({ kg: 60 - i })))).toHaveLength(6);
  });

  it('measures the change to a tenth of a kilo', () => {
    expect(weightChange(54.1, 52.35)).toBe(1.8);
    expect(weightChange(50, 50.04)).toBe(0);
    expect(weightChange(49.5, 51)).toBe(-1.5);
  });
});
