// A health worker's facility by its id, for My care's check before sharing (phase D, D10; DB9).
// It reads the site's own list (/data/facilities.json, which every build precaches) without
// importing src/lib/core: a chunk shared with the public pages would join their precache
// (scripts/care-assets.mjs). tests/unit/care-facility.test.ts ties the path to FACILITIES_URL and
// these names to the Places pages' own (src/lib/core/text.ts titleCase) for every row.

/** src/lib/core/data.ts FACILITIES_URL. */
export const FACILITIES_PATH = '/data/facilities.json';

// src/lib/core/text.ts, as it is: the PhilHealth list writes names in capitals.
const SMALL = new Set(['and', 'of', 'the', 'for', 'ng', 'sa', 'at', 'to', 'in', 'on', 'or', 'de', 'del', 'dela']);
const ACRONYMS = new Set([
  'TB', 'DOTS', 'IDOTS', 'RHU', 'PPMD', 'LCP', 'NCPR', 'EDSA', 'QI', 'BF', 'RITM', 'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'XI', 'XII',
  'XIII', 'NCR', 'CAR', 'PGH', 'OPD', 'HIV', 'LGU', 'C3', 'DOH', 'UP', 'UST', 'UERM', 'FEU', 'BGHMC', 'MMC',
]);
const SEPARATOR = /^(\s+|\/|-|\(|\))$/;

/** "BANGUED RURAL HEALTH UNIT" → "Bangued Rural Health Unit", as the Places pages show it. */
export function facilityTitle(text: unknown): string {
  let first = true;
  return String(text ?? '')
    .split(/(\s+|\/|-|\(|\))/)
    .map((token) => {
      if (!token || SEPARATOR.test(token)) return token;
      if (/^([A-Za-z]\.){1,3}$/.test(token)) {
        first = false;
        return token.toUpperCase();
      }
      const core = token.replace(/[.,;:]+$/, '');
      const trail = token.slice(core.length);
      const upper = core.toUpperCase();
      let out: string;
      if (ACRONYMS.has(upper)) out = upper;
      else if (/^\d/.test(core)) out = core.replace(/^(\d+)(ST|ND|RD|TH)$/i, (_, digits: string, suffix: string) => digits + suffix.toLowerCase());
      else if (!first && SMALL.has(core.toLowerCase())) out = core.toLowerCase();
      else out = core.charAt(0).toUpperCase() + core.slice(1).toLowerCase();
      first = false;
      return out + trail;
    })
    .join('');
}

let names: Promise<Map<string, string>> | null = null;

/** The facility's name, or null when the list can't load or has no such id: the worker's name still shows. */
export async function facilityName(id: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  if (!names) {
    const request = fetcher(FACILITIES_PATH)
      .then((response) => {
        if (!response.ok) throw new Error(`${FACILITIES_PATH}: HTTP ${response.status}`);
        return response.json() as Promise<{ facilities?: { id: string; name: string }[] }>;
      })
      .then((file) => new Map((file.facilities ?? []).map((row) => [row.id, facilityTitle(row.name)])));
    names = request;
    request.catch(() => {
      if (names === request) names = null;
    });
  }
  try {
    return (await names).get(id) ?? null;
  } catch {
    return null;
  }
}
