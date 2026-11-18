// Home's two glass badges (design v3, from 1200px; HANDOFF.md, "Design v3", Home): read from
// data/tb-ph-data.json at build time, never typed in, as Home.dc.html's loadFacts() reads them.
// They go into the page's HTML, so no width fetches the data file for them.
import stats from '../../data/tb-ph-data.json' with { type: 'json' };

export interface HeroFacts {
  /** TB testing sites in the latest year with a count ("2,929"), and that year. */
  sites: string;
  sitesYear: string;
  /** Treatment success for the 2023 cohort, rounded to a whole percent ("84%"), and the cohort's year. */
  success: string;
  successYear: string;
}

export function heroFacts(): HeroFacts {
  const net = stats.diagnostics_network.series.filter((row) => row.diagnostic_sites != null).at(-1);
  const tx = stats.treatment_outcomes.new_and_relapse_2023;
  if (!net || net.diagnostic_sites == null || tx.success_pct == null) throw new Error('hero: the data has no testing sites or treatment success');
  return {
    sites: net.diagnostic_sites.toLocaleString('en-US'),
    sitesYear: String(net.year),
    success: `${Math.round(tx.success_pct)}%`,
    successYear: String(tx.cohort_year),
  };
}
