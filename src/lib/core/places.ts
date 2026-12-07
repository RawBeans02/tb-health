// The Places list's filters and sorting, ported from Places.dc.html (filtered). Filters are
// held in memory only, never written to the URL (D20).
import { offers, type Place, type Service } from './facility.ts';
import { km, type Point } from './geo.ts';
import { contains, norm } from './text.ts';

export type Sector = '' | 'gov' | 'priv';

export interface PlaceFilters {
  /** Words that must all appear in the name, city or province (two letters: at a word start). */
  q: string;
  svc: '' | Service;
  region: string;
  prov: string;
  sector: Sector;
}

export const NO_FILTERS: PlaceFilters = { q: '', svc: '', region: '', prov: '', sector: '' };

/**
 * A place's region on the Find pages: DOH's (V39, data/clinic-towns.json), or PhilHealth's for a
 * row without one (synthetic). Call and the Data page's chart keep PhilHealth's (`code`).
 */
export const regionOf = (p: Place): string => p.dohCode || p.code;

export interface Listed {
  p: Place;
  d: number | null;
  /** In the typed town (V40): its town code is the typed place's, never by name. */
  here?: boolean;
}

/**
 * The places to list. With the X-ray filter and no confirmed X-ray site among the other
 * matches, it lists those matches instead and says so (`noXray`). Sorted when there's an origin
 * and the switch is on: a typed town's places first (V40), then by distance between town
 * points, places without coordinates last, then by name. `townFirst`: the typed town's places
 * lead the list.
 */
export function filterPlaces(
  list: readonly Place[],
  f: PlaceFilters,
  origin: (Point & { town?: string }) | null,
  byDistance: boolean,
): { rows: Listed[]; noXray: boolean; townFirst: boolean } {
  const tokens = norm(f.q).split(' ').filter(Boolean);
  const base = list.filter(
    (p) =>
      (!f.region || regionOf(p) === f.region) &&
      (!f.prov || p.prov === f.prov) &&
      (!f.sector || (f.sector === 'gov') === p.gov) &&
      tokens.every((t) => contains(p.key, t)),
  );
  const svc = f.svc;
  let shown = svc ? base.filter((p) => offers(p, svc)) : base;
  let noXray = false;
  if (svc === 'xray' && !shown.length && base.length) {
    noXray = true;
    shown = base;
  }
  const town = origin?.town ?? '';
  const rows: Listed[] = shown.map((p) => ({
    p,
    d: origin && p.lat !== null && p.lng !== null ? km(origin, { lat: p.lat, lng: p.lng }) : null,
    here: !!town && p.townCode === town,
  }));
  const sorted = !!origin && byDistance;
  if (sorted) {
    rows.sort(
      (a, b) =>
        Number(!!b.here) - Number(!!a.here) ||
        Number(a.d === null) - Number(b.d === null) ||
        (a.d ?? 0) - (b.d ?? 0) ||
        a.p.name.localeCompare(b.p.name, 'en'),
    );
  }
  return { rows, noXray, townFirst: sorted && !!rows[0]?.here };
}

/** Regions in the list, by name: DOH's names, where a place has one (V39). */
export function regionOptions(list: readonly Place[]): { code: string; name: string }[] {
  const byCode = new Map<string, string>();
  for (const p of list) {
    if (p.dohRegion) byCode.set(p.dohCode, p.dohRegion);
    else if (!byCode.has(p.code)) byCode.set(p.code, p.region || p.code);
  }
  return [...byCode].map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Provinces and cities, within a region when one is chosen. */
export function provinceOptions(list: readonly Place[], region: string): string[] {
  return [...new Set(list.filter((p) => !region || regionOf(p) === region).map((p) => p.prov).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/** Filters counted on the "Filters (n)" button: search, region, province and type (not the service). */
export function activeFilters(f: PlaceFilters): number {
  return [f.q.trim(), f.region, f.prov, f.sector].filter(Boolean).length;
}
