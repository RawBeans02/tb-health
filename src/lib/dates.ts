// Dates shown on the site ("Last updated …") come from the data files' meta, not typed
// into copy (PLAN §4.3).
import claims from '../../data/claims.json' with { type: 'json' };
import stats from '../../data/tb-ph-data.json' with { type: 'json' };

/** The newest of the data files' `generated` dates (ISO yyyy-mm-dd). */
export const LAST_UPDATED: string = [stats.meta.generated, claims.meta.generated].sort().at(-1)!;

/** The WHO report behind the TB figures (V41's source line): its year, from the data pack's meta. */
export const WHO_REPORT_YEAR: string = /Report (\d{4})/.exec(stats.meta.latest_who_report)![1]!;

/** When the WHO figures were taken (V41's source line): the data pack's `generated` date (ISO). */
export const WHO_ACCESSED: string = stats.meta.generated;

export { formatDate } from './format-date.ts';
