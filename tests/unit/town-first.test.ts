// Your town first (V40; the lead's brief, task 7). With a typed town, its places come first,
// marked by town code, never by name; then the others by distance between town points, then by
// name. A typed province, or "Use my location", marks none; a city group in one town ("Manila")
// only when typed by its own name.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { joinTowns } from '../../scripts/prepare-data.mjs';
import { buildDataset } from '../../src/lib/core/data.ts';
import { prepare, type FacilityRow } from '../../src/lib/core/facility.ts';
import { filterPlaces, NO_FILTERS } from '../../src/lib/core/places.ts';
import { inTypedTown, isPoint, resolveOrigin, route, type Origin } from '../../src/lib/core/route.ts';

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

function row(overrides: Partial<FacilityRow>): FacilityRow {
  return {
    id: 'SYN-1',
    name: 'SYNTHETIC TEST CLINIC',
    sector: 'Government',
    city_municipality: 'Testville',
    province_or_city_group: 'Test Province',
    region_code: 'R1',
    svc_chest_xray: 'unknown',
    svc_tb_test: 'yes',
    svc_free_tb_medicines: 'yes',
    lat: 15,
    lng: 121,
    geo_precision: 'town',
    ...overrides,
  };
}

describe('filterPlaces with a typed town (synthetic rows)', () => {
  const alpha = { town_code: '0000000001', town: 'Alpha', lat: 15, lng: 121 };
  const beta = { town_code: '0000000002', town: 'Beta', lat: 15.1, lng: 121 };
  const gamma = { town_code: '0000000003', town: 'Gamma', lat: 15.3, lng: 121 };
  const list = [
    prepare(row({ id: 'G1', name: 'SYNTHETIC GAMMA CLINIC', ...gamma })),
    prepare(row({ id: 'B2', name: 'SYNTHETIC BETA WEST CLINIC', ...beta })),
    prepare(row({ id: 'A2', name: 'SYNTHETIC ALPHA SOUTH CLINIC', ...alpha })),
    prepare(row({ id: 'B1', name: 'SYNTHETIC BETA EAST CLINIC', ...beta })),
    prepare(row({ id: 'A1', name: 'SYNTHETIC ALPHA NORTH CLINIC', ...alpha })),
    prepare(row({ id: 'N1', name: 'SYNTHETIC UNPINNED CLINIC', lat: null, lng: null })),
  ];
  // Typed "Beta": the origin is Beta's town point.
  const typed = { lat: 15.1, lng: 121, prov: 'Test Province', label: 'Beta, Test Province', town: '0000000002' };
  const ids = (rows: { p: { id: string } }[]) => rows.map((r) => r.p.id);

  it("puts the town's places first, then by distance between town points, then by name", () => {
    const { rows, townFirst } = filterPlaces(list, NO_FILTERS, typed, true);
    // Beta (here, by name), then Alpha 11 km and Gamma 22 km (by name within Alpha), unpinned last.
    expect(ids(rows)).toEqual(['B1', 'B2', 'A1', 'A2', 'G1', 'N1']);
    expect(rows.map((r) => !!r.here)).toEqual([true, true, false, false, false, false]);
    expect(townFirst).toBe(true);
  });

  it("marks the town's places with the switch off, but they don't lead, so no \"your town first\"", () => {
    const { rows, townFirst } = filterPlaces(list, NO_FILTERS, typed, false);
    expect(ids(rows)).toEqual(['G1', 'B2', 'A2', 'B1', 'A1', 'N1']);
    expect(rows.filter((r) => r.here).map((r) => r.p.id)).toEqual(['B2', 'B1']);
    expect(townFirst).toBe(false);
  });

  it('says "your town first" only when the town has a place in what is shown', () => {
    const { rows, townFirst } = filterPlaces(list, { ...NO_FILTERS, q: 'alpha' }, typed, true);
    expect(ids(rows)).toEqual(['A1', 'A2']);
    expect(townFirst).toBe(false);
  });

  it('marks none for a typed province or after "Use my location": distances for all', () => {
    for (const origin of [
      { lat: 15.1, lng: 121, prov: 'Test Province', label: 'Test Province' },
      { lat: 15.1, lng: 121, gps: true as const },
    ]) {
      const { rows, townFirst } = filterPlaces(list, NO_FILTERS, origin, true);
      expect(rows.some((r) => r.here)).toBe(false);
      expect(townFirst).toBe(false);
      expect(ids(rows)).toEqual(['B1', 'B2', 'A1', 'A2', 'G1', 'N1']);
    }
  });
});

// Home's route rows and heading, and the place page, take Find care's rule (V40): inTypedTown.
describe("inTypedTown on Home's route (synthetic rows)", () => {
  const alpha = { town_code: '0000000001', town: 'Alpha', lat: 15, lng: 121 };
  const beta = { town_code: '0000000002', town: 'Beta', lat: 15.1, lng: 121 };
  const list = [
    prepare(row({ id: 'B1', name: 'SYNTHETIC BETA CLINIC', ...beta })),
    prepare(row({ id: 'A1', name: 'SYNTHETIC ALPHA CLINIC', ...alpha })),
    // No town code, about 6 km from Beta's point.
    prepare(row({ id: 'T1', name: 'SYNTHETIC TOWNLESS CLINIC', lat: 15.05, lng: 121 })),
  ];
  const typed: Origin = { lat: 15.1, lng: 121, prov: 'Test Province', label: 'Beta, Test Province', town: '0000000002' };
  /** The TB test stop's rows: id, in the typed town, km rounded. */
  const stop = (origin: Origin) => route(list, origin, ['test']).stops[0].items.map((x) => [x.p.id, inTypedTown(origin, x.p), Math.round(x.d ?? -1)]);

  it('typed town: its row is in it; a row in another town, or with no town, is not and keeps its distance', () => {
    expect(stop(typed)).toEqual([
      ['B1', true, 0],
      ['T1', false, 6],
      ['A1', false, 11],
    ]);
  });

  it('"Use my location" at the same point marks none', () => {
    expect(stop({ lat: 15.1, lng: 121, gps: true })).toEqual([
      ['B1', false, 0],
      ['T1', false, 6],
      ['A1', false, 11],
    ]);
  });

  it('a typed place with no town marks none: a province, unmatched text, no origin', () => {
    expect(stop({ lat: 15.1, lng: 121, prov: 'Test Province', label: 'Test Province' }).map(([, here]) => here)).toEqual([false, false, false]);
    for (const origin of [{ text: 'Beta', label: 'Beta' }, null]) expect(list.map((p) => inTypedTown(origin, p))).toEqual([false, false, false]);
  });

  it("marks the same places as Find care's list", () => {
    const { rows } = filterPlaces(list, NO_FILTERS, typed, true);
    expect(rows.map((r) => [r.p.id, r.here])).toEqual(rows.map((r) => [r.p.id, inTypedTown(typed, r.p)]));
    expect(rows.filter((r) => r.here).map((r) => r.p.id)).toEqual(['B1']);
  });
});

describe('with the full list (data/clinic-towns.json)', () => {
  const rows = joinTowns(read('data/tb-dots-facilities.json').facilities, read('data/clinic-towns.json')).rows as FacilityRow[];
  const data = buildDataset({ meta: { title: 'list', source: 'PhilHealth', count: rows.length, sample: false, synthetic: false }, aliases: {}, facilities: rows });
  const places = rows.map((r) => prepare(r));

  it('typed "San Jose" with its province marks only that town\'s places, by town code', () => {
    const sanJose = data.gaz.filter((g) => g.kind === 'city' && g.name === 'San Jose');
    expect(sanJose.map((g) => g.prov)).toEqual(['Antique', 'Camarines Sur', 'Dinagat Islands', 'Occidental Mindoro', 'Tarlac']);
    for (const g of sanJose) {
      const origin = resolveOrigin({ text: `San Jose, ${g.prov}`, gps: null, myLocation: [] }, data.gaz);
      expect(origin && isPoint(origin) && 'town' in origin ? origin.town : '', `San Jose, ${g.prov}`).toBe(g.town);
      const result = filterPlaces(data.list, NO_FILTERS, origin && isPoint(origin) ? origin : null, true);
      const inTown = places.filter((p) => p.townCode === g.town);
      expect(inTown.length).toBeGreaterThan(0);
      const here = result.rows.filter((r) => r.here);
      expect(here.map((r) => r.p.id).sort()).toEqual(inTown.map((p) => p.id).sort());
      expect(result.rows.slice(0, here.length).every((r) => r.here)).toBe(true);
      expect(result.townFirst).toBe(true);
      // The other San Jose towns' places are listed by distance, never "In San Jose".
      const others = result.rows.filter((r) => r.p.city === 'San Jose' && r.p.townCode !== g.town);
      expect(others.length).toBeGreaterThan(0);
      expect(others.every((r) => !r.here && r.d !== null && r.d > 0)).toBe(true);
    }
  });

  it('typed by its own name, a city group in one town is that town: "Manila", "Taguig City"', () => {
    const typedTown = (text: string) => {
      const origin = resolveOrigin({ text, gps: null, myLocation: [] }, data.gaz);
      const result = filterPlaces(data.list, NO_FILTERS, origin && isPoint(origin) ? origin : null, true);
      return { label: origin && 'label' in origin ? origin.label : null, town: origin && 'town' in origin ? origin.town : undefined, townFirst: result.townFirst, here: result.rows.filter((r) => r.here).length };
    };
    const MANILA = { label: 'City of Manila', town: '1380600000', townFirst: true, here: 54 };
    for (const text of ['Manila', 'manila', 'City of Manila', 'Manila, Metro Manila']) expect([text, typedTown(text)]).toEqual([text, MANILA]);
    expect(typedTown('Taguig City')).toEqual({ label: 'Taguig City', town: '1381500000', townFirst: true, here: 41 });
    expect(typedTown('Taguig City, NCR')).toEqual({ label: 'Taguig City', town: '1381500000', townFirst: true, here: 41 });
    expect(typedTown('San Juan City')).toEqual({ label: 'San Juan City', town: '1381400000', townFirst: true, here: 9 });
    // A text that only lands on the City of Manila (the Metro Manila reading) isn't in it: no town, distances for all.
    for (const text of ['Metro Manila', 'Cubao, Metro Manila', 'BGC, Metro Manila', 'Alabang, Metro Manila', 'Brgy. Bagumbayan, Metro Manila']) {
      expect([text, typedTown(text)]).toEqual([text, { label: 'City of Manila', town: undefined, townFirst: false, here: 0 }]);
    }
  });

  it('a typed province carries no town', () => {
    const origin = resolveOrigin({ text: 'Antique', gps: null, myLocation: [] }, data.gaz);
    expect(origin && isPoint(origin)).toBeTruthy();
    expect(origin && 'town' in origin ? origin.town : undefined).toBeUndefined();
  });
});
