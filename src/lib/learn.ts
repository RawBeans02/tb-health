// Learn's structure (Learn.dc.html): sections in order, their blocks, the claims under
// "By the numbers" (README:231) and the sources line. Copy is in src/content/learn.ts.
import stats from '../../data/tb-ph-data.json' with { type: 'json' };
import type { learn } from '../content/learn.ts';

type Key = keyof typeof learn;

export type Block = { kind: 'p'; key: Key } | { kind: 'ol' | 'ul'; keys: Key[] } | { kind: 'actions' } | { kind: 'myths' };

export const SECTIONS: readonly { id: string; blocks: Block[] }[] = [
  { id: 'l1', blocks: [{ kind: 'p', key: 'l1_p1' }, { kind: 'p', key: 'l1_p2' }] },
  { id: 'l2', blocks: [{ kind: 'p', key: 'l2_p1' }] },
  { id: 'l3', blocks: [{ kind: 'p', key: 'l3_p1' }, { kind: 'p', key: 'l3_p2' }, { kind: 'p', key: 'l3_p3' }] },
  { id: 'l4', blocks: [{ kind: 'p', key: 'l4_p1' }] },
  { id: 'l5', blocks: [{ kind: 'p', key: 'l5_p1' }, { kind: 'ol', keys: ['l5_ol1', 'l5_ol2', 'l5_ol3'] }, { kind: 'p', key: 'l5_p2' }, { kind: 'actions' }] },
  { id: 'l6', blocks: [{ kind: 'p', key: 'l6_p1' }, { kind: 'p', key: 'l6_p2' }, { kind: 'p', key: 'l6_p3' }, { kind: 'p', key: 'l6_p4' }, { kind: 'p', key: 'l6_p5' }, { kind: 'p', key: 'l6_p6' }] },
  { id: 'l7', blocks: [{ kind: 'p', key: 'l7_p1' }] },
  { id: 'l8', blocks: [{ kind: 'p', key: 'l8_p1' }, { kind: 'ul', keys: ['l8_ul1', 'l8_ul2', 'l8_ul3', 'l8_ul4'] }] },
  { id: 'l9', blocks: [{ kind: 'p', key: 'l9_p1' }, { kind: 'p', key: 'l9_p2' }] },
  { id: 'l10', blocks: [{ kind: 'myths' }] },
];

/**
 * Claims from data/claims.json under each section's "By the numbers" (README:231), as the drop's
 * Learn.dc.html NUMS lists them: L4's and L9's numbers are in their figures now (v2 copy trim,
 * V30), so L4 drops drivers-attributable and L9 has none.
 */
export const NUMBERS: Record<string, string[]> = {
  l1: ['burden-cases', 'burden-deaths'],
  l3: ['gap-missed'],
  l4: ['who-men', 'who-children'],
  l5: ['test-sites', 'test-couriers', 'test-xray-yakap'],
  l6: ['tx-success', 'tx-ltfu', 'tx-free'],
  l7: ['tx-dr', 'tx-dr-success'],
  l8: ['prev-tpt', 'prev-bcg'],
};

/**
 * The sections with a figure (v9, Learn.dc.html), drawn after the section's text and before its
 * "By the numbers". Static HTML and CSS, built here: Learn ships no script for them.
 */
export const FIGURES = ['l1', 'l2', 'l3', 'l4', 'l6', 'l7', 'l9'] as const;
export type Figure = (typeof FIGURES)[number];

/** L4's case counts as Learn.dc.html rounds them: the nearest 1,000 from 10,000, else the nearest 100. */
export function roundCases(n: number): number {
  return n >= 10000 ? Math.round(n / 1000) * 1000 : Math.round(n / 100) * 100;
}

type RiskRow = { key: string; risk_factor: string; cases: number };

/**
 * L4's rows, from tb-ph-data.json's risk_factor_attributable_cases_2024, in the file's order:
 * the rounded count (en-US digits in both languages, as the prototype has them) and the bar's
 * width as a share of the largest, to one decimal.
 */
export function riskRows(rows: readonly RiskRow[] = stats.risk_factor_attributable_cases_2024): { key: string; value: string; pct: number }[] {
  const max = Math.max(...rows.map((r) => r.cases), 1);
  return rows.map((r) => ({ key: r.key, value: roundCases(r.cases).toLocaleString('en-US'), pct: Number(((r.cases / max) * 100).toFixed(1)) }));
}

/** L9's two grids, from tb-ph-data.json's patient_costs: households in 100, rounded (42.4 to 42, 89.7 to 90). */
export function catastrophic(costs: { catastrophic_cost_pct_all: number; catastrophic_cost_pct_drtb: number } = stats.patient_costs): { all: number; dr: number } {
  return { all: Math.round(costs.catastrophic_cost_pct_all), dr: Math.round(costs.catastrophic_cost_pct_drtb) };
}

/** Line icons for L2's "Not through" (32 x 32): hand, plate and utensils, sweat drop (Learn.dc.html FIG_ICONS). */
export const NOT_THROUGH_ICONS = [
  'M9 16V8.5a1.8 1.8 0 0 1 3.6 0V15M12.6 14V6.5a1.8 1.8 0 0 1 3.6 0V14M16.2 14V7.5a1.8 1.8 0 0 1 3.6 0V15M19.8 15v-4a1.8 1.8 0 0 1 3.6 0v7.5c0 5-3.5 8.5-8 8.5h-.8c-2.6 0-4.4-1.2-5.9-3.4L6.1 19a1.8 1.8 0 0 1 2.9-2.1L9 17',
  'M23 16a7 7 0 1 1-14 0a7 7 0 1 1 14 0zM5 6v20M3 6v4a2 2 0 0 0 4 0V6M27.5 6c-2 2-2.5 5-2.5 8h2.5v12',
  'M16 5c3.5 5 7 9 7 13a7 7 0 0 1-14 0c0-4 3.5-8 7-13z',
] as const;

/** Each section's sources (pack §10 ids), in the prototype's order. */
export const SECTION_SOURCES: Record<string, string[]> = {
  l1: ['S2'],
  l2: ['S2', 'S7', 'S11'],
  l3: ['S2', 'S5', 'S6', 'S9'],
  l4: ['S2', 'S6', 'S10', 'S1'],
  l5: ['S11', 'S15', 'S13', 'S5', 'S12'],
  l6: ['S12', 'S11', 'S13', 'S15'],
  l7: ['S1', 'S12'],
  l8: ['S1', 'S12', 'S2', 'S16'],
  l9: ['S11', 'S17'],
  l10: ['S2', 'S18', 'S7', 'S11', 'S9', 'S1', 'S19', 'S5', 'S12', 'S15'],
};

/** Source names and links for those lines (Learn.dc.html S). */
export const SOURCES: Record<string, { name: string; url: string }> = {
  S1: { name: 'WHO Global Tuberculosis Report 2025', url: 'https://www.who.int/teams/global-tuberculosis-programme/tb-reports/global-tuberculosis-report-2025' },
  S2: { name: 'WHO: Tuberculosis', url: 'https://who.int/tb' },
  S5: { name: 'DOH Administrative Order 2020-0056', url: 'https://law.upd.edu.ph/wp-content/uploads/2021/04/DOH-Administrative-Order-No-2020-0056.pdf' },
  S6: { name: 'Active case finding in the Philippines (PMC)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6719270' },
  S7: { name: 'SunStar, 2025', url: 'https://www.sunstar.com.ph/manila/close-to-200000-tb-cases-recorded-in-2025' },
  S9: { name: 'Manila Bulletin, 13 July 2026', url: 'https://mb.com.ph/2026/07/13/many-filipinos-still-mistake-tb-for-an-ordinary-cough-expert-says' },
  S10: { name: 'Daily Tribune, 5 April 2026', url: 'https://tribune.net.ph/amp/story/2026/04/05/tb-remains-a-major-health-threat' },
  S11: { name: 'DZRH, March 2026', url: 'https://dzrh.com.ph/post/more-contagious-than-covid-doh-explains-why-tb-cases-spiked-to-102000-in-metro-manila-post-lockdown' },
  S12: {
    name: 'WHO Philippines and DOH, 12 November 2025',
    url: 'https://www.who.int/philippines/news/detail/12-11-2025-who--doh-target-12m-filipinos-to-be-screened-for-tuberculosis-by-2026--philippines-aims-to-double-budget-for-tb-services',
  },
  S13: { name: 'PhilHealth, 11 November 2024', url: 'https://www.philhealth.gov.ph/news/up/article/2024/news_6731aabf922b2.php' },
  S15: { name: 'DZRH, 23 March 2026', url: 'https://www.dzrh.com.ph/post/doh-guarantees-free-tb-meds-prioritizes-2027-budget-allocation' },
  S16: { name: 'Philstar/AFP, 14 November 2025', url: 'https://www.philstar.com/headlines/2025/11/14/2487103/philippines-has-3rd-highest-tb-cases-worldwide' },
  S17: { name: 'PLOS ONE, 2022: first national TB patient cost survey', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8884492/' },
  S18: { name: 'Los Baños Times', url: 'https://lbtimes.ph/page/280/?Itemid=4' },
  S19: { name: 'Southeastern National TB Center', url: 'https://sntc.medicine.ufl.edu/Files/Products/Philippines.pdf' },
};

/** Splits pack-style *italics* into runs: [text, italic, text, …]. */
export function italics(text: string): { text: string; italic: boolean }[] {
  return text.split(/\*(.*?)\*/).map((part, i) => ({ text: part, italic: i % 2 === 1 })).filter((r) => r.text);
}
