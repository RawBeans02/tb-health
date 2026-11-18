// Learn's structure against its data: every claim, source and string it names exists.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { learn } from '../../src/content/learn.ts';
import { catastrophic, FIGURES, italics, NUMBERS, riskRows, roundCases, SECTION_SOURCES, SECTIONS, SOURCES } from '../../src/lib/learn.ts';

const claims = JSON.parse(readFileSync('data/claims.json', 'utf8'));
const stats = JSON.parse(readFileSync('data/tb-ph-data.json', 'utf8'));
const ids = new Set(claims.claims.map((c: { id: string }) => c.id));

describe('Learn', () => {
  it('has ten sections, each with a heading string', () => {
    expect(SECTIONS.map((s) => s.id)).toEqual(['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l8', 'l9', 'l10']);
    for (const s of SECTIONS) expect(learn).toHaveProperty(`${s.id}_h`);
  });

  it('names only claims in claims.json (15 of them: L4 and L9 show theirs in figures, V30) and sources it can link', () => {
    const named = Object.values(NUMBERS).flat();
    expect(named).toHaveLength(15);
    expect(named).not.toContain('drivers-attributable');
    expect(named).not.toContain('cost-catastrophic');
    expect(NUMBERS).not.toHaveProperty('l9');
    for (const id of named) expect(ids.has(id), id).toBe(true);
    for (const list of Object.values(SECTION_SOURCES)) for (const sid of list) expect(SOURCES, sid).toHaveProperty(sid);
  });

  it('turns pack-style *italics* into runs', () => {
    expect(italics('caused by *Mycobacterium tuberculosis*. It')).toEqual([
      { text: 'caused by ', italic: false },
      { text: 'Mycobacterium tuberculosis', italic: true },
      { text: '. It', italic: false },
    ]);
  });

  it('flags every L6 string for the clinical review', () => {
    const l6 = Object.entries(learn).filter(([k]) => k.startsWith('l6_'));
    expect(l6.length).toBeGreaterThan(5);
    for (const [, str] of l6) expect(str.flags).toContain('REVIEW');
  });
});

describe("Learn's figures (v9, step 16)", () => {
  const figureKeys = Object.keys(learn).filter((k) => /^l\d+_fig_/.test(k));

  it('L1, L2, L3, L4, L6, L7 and L9 have one, each with its caption string', () => {
    expect([...FIGURES]).toEqual(['l1', 'l2', 'l3', 'l4', 'l6', 'l7', 'l9']);
    for (const id of FIGURES) expect(learn).toHaveProperty(`${id}_fig_title`);
    expect(figureKeys).toHaveLength(44);
  });

  it("every figure string is the pack's, its Filipino flagged FIL-REVIEW; L6's 7 are also [REVIEW] (V30)", () => {
    for (const key of figureKeys) {
      const str = learn[key as keyof typeof learn];
      expect(str.origin, key).toBe('pack');
      expect(str.flags, key).toContain('FIL-REVIEW');
      expect(str.flags?.includes('REVIEW'), key).toBe(key.startsWith('l6_'));
    }
    expect(figureKeys.filter((k) => k.startsWith('l6_'))).toHaveLength(7);
  });

  it('rounds L4 as the prototype does: the nearest 1,000 from 10,000, else the nearest 100', () => {
    expect([70714, 66603, 60916, 52985, 4592, 9950, 10499].map(roundCases)).toEqual([71000, 67000, 61000, 53000, 4600, 10000, 10000]);
  });

  it("reads L4's rows from tb-ph-data.json, each with a label in the pack and a bar as a share of the largest", () => {
    const rows = riskRows();
    expect(rows.map((r) => r.value)).toEqual(['71,000', '67,000', '61,000', '53,000', '4,600']);
    expect(rows.map((r) => r.pct)).toEqual([100, 94.2, 86.1, 74.9, 6.5]);
    for (const { key } of stats.risk_factor_attributable_cases_2024) expect(learn, key).toHaveProperty(`l4_fig_${key}`);
  });

  it("reads L9's two grids from tb-ph-data.json, rounded: 42.4 to 42 and 89.7 to 90", () => {
    expect(stats.patient_costs.catastrophic_cost_pct_all).toBe(42.4);
    expect(stats.patient_costs.catastrophic_cost_pct_drtb).toBe(89.7);
    expect(catastrophic()).toEqual({ all: 42, dr: 90 });
  });
});
