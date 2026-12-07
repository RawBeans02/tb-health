// The clinic map's towns (V39, V40; the lead's brief, task 1): data/clinic-towns.json joined into the
// real list and the sample by source_row (scripts/prepare-data.mjs). Every row joins by row and name;
// only the points and the new fields change, so place ids, Call's numbers and the Data page's region
// counts stay as they are; the region counts match the masterlist; typed places keep their answers.
import { existsSync, readFileSync } from 'node:fs';
import { join as joinPath } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildClinicTowns, decodeTowns, DOH_REGIONS, insideTown } from '../../scripts/import-clinic-towns.mjs';
import { assignPlaceIds, joinTowns, nameCheck, regionCounts, townLabels } from '../../scripts/prepare-data.mjs';
import { prepare, type FacilityRow } from '../../src/lib/core/facility.ts';
import { buildGazetteer, cityTowns, km, matchPlace, type GazEntry } from '../../src/lib/core/geo.ts';

type Row = FacilityRow & { source_row?: number };
interface Entry {
  row: number;
  name_check: string;
  town_code: string;
  psgc_name: string;
  lat: number;
  lng: number;
  point_from: string;
  region: string;
  region_code: string;
}

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const clinicTowns: { rows: Entry[]; inputs: Record<string, string> } = read('data/clinic-towns.json');
const real: Row[] = read('data/tb-dots-facilities.json').facilities;
const sample: Row[] = read('data/tb-dots-facilities-SAMPLE.json').facilities;
const join = (rows: Row[]): { rows: Row[]; failures: string[] } => joinTowns(rows, clinicTowns);
const joined = join(real);
const NEW_FIELDS = ['town_code', 'town', 'doh_region_code', 'doh_region'];
const MANILA = '1380600000';

describe('data/clinic-towns.json', () => {
  it('has one entry per row of the list, in row order', () => {
    expect(real).toHaveLength(2097);
    expect(clinicTowns.rows).toHaveLength(2097);
    expect(clinicTowns.rows.map((e) => e.row)).toEqual(real.map((r) => r.source_row));
    expect(real.map((r) => r.source_row)).toEqual(real.map((_, i) => i + 1));
  });

  it('holds only the row, a name check, the town, its point and DOH region: no names, phones, emails or streets', () => {
    for (const e of clinicTowns.rows) {
      expect(Object.keys(e).sort()).toEqual(['lat', 'lng', 'name_check', 'point_from', 'psgc_name', 'region', 'region_code', 'row', 'town_code']);
      expect(e.name_check).toMatch(/^[0-9a-f]{12}$/);
    }
    const text = readFileSync('data/clinic-towns.json', 'utf8');
    expect(text).not.toContain('@');
    for (const r of real.slice(0, 200)) {
      expect(text).not.toContain(r.name);
      if (r.street) expect(text).not.toContain(`"${r.street}"`);
      if (r.phone) expect(text).not.toContain(r.phone);
    }
  });

  it("checks each row's name: the list's name, normalised, is the entry's", () => {
    expect(real.filter((r, i) => nameCheck(r.name) !== clinicTowns.rows[i].name_check).map((r) => r.source_row)).toEqual([]);
    // Row 1372 differs from the package's spelling only by a space ("HINOBA-AN" / "Hinoba- An").
    expect(nameCheck('HINOBA-AN RURAL HEALTH UNIT')).toBe(nameCheck('Hinoba- An Rural Health Unit'));
  });

  it('gives each town one point, inside the Philippines, from today\'s town centre for 1,040 towns and the package for 216', () => {
    const towns = new Map<string, Entry>();
    for (const e of clinicTowns.rows) {
      const seen = towns.get(e.town_code);
      if (seen) expect([e.lat, e.lng, e.point_from, e.psgc_name, e.region]).toEqual([seen.lat, seen.lng, seen.point_from, seen.psgc_name, seen.region]);
      else towns.set(e.town_code, e);
      expect(e.lat).toBeGreaterThan(4.2);
      expect(e.lat).toBeLessThan(21.5);
      expect(e.lng).toBeGreaterThan(116);
      expect(e.lng).toBeLessThan(127);
    }
    expect(towns.size).toBe(1256);
    const from = [...towns.values()].map((e) => e.point_from);
    expect(from.filter((f) => f === 'town-centre')).toHaveLength(1040);
    expect(from.filter((f) => f === 'package')).toHaveLength(216);
  });

  it("uses DOH's regions, each with the site's code, and each town's PSGC code starts with its region's", () => {
    for (const e of clinicTowns.rows) {
      const region = DOH_REGIONS[e.region as keyof typeof DOH_REGIONS];
      expect(region, e.region).toBeDefined();
      expect(e.region_code).toBe(region.code);
      expect(e.town_code.startsWith(region.psgc)).toBe(true);
    }
  });
});

describe('the join (prepare-data joinTowns)', () => {
  it('joins every row of the real list, with no failures', () => {
    expect(joined.failures).toEqual([]);
    expect(joined.rows).toHaveLength(2097);
  });

  it('changes only the point and geo_precision, and adds the town and DOH region', () => {
    const POINT = ['lat', 'lng', 'geo_precision'];
    const without = (row: object, keys: string[]) => Object.fromEntries(Object.entries(row).filter(([k]) => !keys.includes(k)));
    joined.rows.forEach((row, i) => {
      const before = real[i];
      expect(Object.keys(row).filter((k) => !(k in before)).sort()).toEqual([...NEW_FIELDS].sort());
      expect(without(row, [...POINT, ...NEW_FIELDS])).toEqual(without(before, POINT));
      expect([row.lat, row.lng, row.geo_precision]).toEqual([clinicTowns.rows[i].lat, clinicTowns.rows[i].lng, 'town']);
    });
  });

  it('keeps region_code and region, so every Call link is the same', () => {
    joined.rows.forEach((row, i) => {
      expect([row.region_code, row.region]).toEqual([real[i].region_code, real[i].region]);
      const [after, before] = [prepare(row), prepare(real[i])];
      expect([after.tel, after.first]).toEqual([before.tel, before.first]);
    });
  });

  it('makes no place precise: a town point is inside the town, not at the clinic', () => {
    expect(joined.rows.map(prepare).filter((p) => p.precise)).toEqual([]);
    expect(real.map(prepare).filter((p) => p.precise)).toHaveLength(168); // the street-address pins before
  });

  it('keeps every place id, and data/place-ids.json is still the list', () => {
    const ids = assignPlaceIds(joined.rows);
    expect(ids).toEqual(assignPlaceIds(real));
    expect([...ids].sort()).toEqual(Object.keys(read('data/place-ids.json').places).sort());
  });

  it("keeps the Data page's region counts as they are (src/generated/region-counts.json)", () => {
    expect(JSON.stringify(regionCounts(joined.rows))).toBe(JSON.stringify(regionCounts(real)));
  });

  it("counts the clinics in DOH's regions as the masterlist's Regions tab does", () => {
    const counts: Record<string, number> = {};
    for (const row of joined.rows) counts[row.doh_region!] = (counts[row.doh_region!] ?? 0) + 1;
    expect(counts).toEqual({
      'Metro Manila (NCR)': 385,
      'Central Luzon (Region III)': 229,
      'Ilocos (Region I)': 165,
      'Calabarzon (Region IV-A)': 144,
      'Central Visayas (Region VII)': 128,
      'Eastern Visayas (Region VIII)': 113,
      'Cagayan Valley (Region II)': 107,
      'Western Visayas (Region VI)': 98,
      'Cordillera (CAR)': 97,
      'Zamboanga Peninsula (Region IX)': 89,
      'Bangsamoro (BARMM)': 82,
      'Caraga (Region XIII)': 80,
      'Bicol (Region V)': 74,
      'Davao (Region XI)': 68,
      'Negros Island (NIR)': 65,
      'Northern Mindanao (Region X)': 59,
      'Soccsksargen (Region XII)': 58,
      Mimaropa: 56,
    });
  });

  it("offers the same counts in the Find pages' region filter (task 3)", async () => {
    const { filterPlaces, NO_FILTERS, regionOptions } = await import('../../src/lib/core/places.ts');
    const places = joined.rows.map((row) => prepare(row));
    const counts = Object.fromEntries(regionOptions(places).map((r) => [r.name, filterPlaces(places, { ...NO_FILTERS, region: r.code }, null, true).rows.length]));
    const table: Record<string, number> = {};
    for (const row of joined.rows) table[row.doh_region!] = (table[row.doh_region!] ?? 0) + 1;
    expect(counts).toEqual(table);
    expect(Object.keys(counts)).toHaveLength(18);
  });

  it('joins the 93-row sample the same way, with no failures', () => {
    const s = join(sample);
    expect(s.failures).toEqual([]);
    expect(s.rows).toHaveLength(93);
    for (const row of s.rows) {
      const twin = joined.rows[row.source_row! - 1];
      expect([row.town_code, row.town, row.lat, row.lng, row.doh_region_code, row.geo_precision]).toEqual([twin.town_code, twin.town, twin.lat, twin.lng, twin.doh_region_code, 'town']);
    }
  });

  it('fails loudly on a missing row, a row with no source_row, or a name that is not the entry\'s', () => {
    const [a, b, c] = real;
    const { failures } = join([{ ...a, source_row: 99999 }, { ...b, source_row: undefined }, { ...c, name: 'SYNTHETIC TEST CLINIC 1' }]);
    expect(failures).toEqual([
      expect.stringContaining('source_row 99999 has no entry'),
      expect.stringContaining('source_row undefined has no entry'),
      expect.stringContaining("isn't the one data/clinic-towns.json has for row 3"),
    ]);
  });
});

describe('{town}, the name people know', () => {
  const towns = new Map<string, Set<string>>();
  for (const row of joined.rows) towns.set(row.town_code!, (towns.get(row.town_code!) ?? new Set()).add(row.town!));

  it('is one name per town', () => {
    expect([...towns.values()].filter((names) => names.size !== 1)).toEqual([]);
  });

  it("is the listed name, except for the City of Manila's districts, Aborlan's hospital and row 2049", () => {
    const differs = joined.rows.filter((row) => row.town !== row.city_municipality).map((row) => `${row.city_municipality} → ${row.town}`);
    expect(new Set(differs)).toEqual(
      new Set([
        ...['Binondo', 'Ermita', 'Intramuros', 'Malate', 'Paco', 'Pandacan', 'Port Area', 'Quiapo', 'Sampaloc', 'San Andres Bukid', 'San Miguel', 'Santa Cruz', 'Santa Mesa', 'Sta. Ana', 'Tondo'].map((d) => `${d}, Manila → Manila`),
        'Rizal (Marcos) → Aborlan',
        'Kabuntalan (Tumbao) → Northern Kabuntalan',
      ]),
    );
    expect(joined.rows.filter((row) => row.town_code === MANILA)).toHaveLength(54);
  });

  it("gives a row whose listed city plans from another town its own town's PSGC name (the lead's fix-up)", () => {
    const at = (n: number) => joined.rows.find((row) => row.source_row === n)!;
    // Listed under Rizal (Marcos) and Kabuntalan (Tumbao), the two listed cities that span two towns.
    expect([1152, 1167, 2046, 2049].map((n) => [n, at(n).city_municipality, at(n).town])).toEqual([
      [1152, 'Rizal (Marcos)', 'Aborlan'], // its town, Aborlan; the city plans from Dr. Jose P. Rizal
      [1167, 'Rizal (Marcos)', 'Rizal (Marcos)'], // Dr. Jose P. Rizal, where the city plans from
      [2046, 'Kabuntalan (Tumbao)', 'Kabuntalan (Tumbao)'], // Kabuntalan, where the city plans from
      [2049, 'Kabuntalan (Tumbao)', 'Northern Kabuntalan'], // its pin is in Northern Kabuntalan
    ]);
    expect([1152, 1167, 2046, 2049].map((n) => at(n).town_code)).toEqual(['1705301000', '1705323000', '1908706000', '1908708000']);
    // And the City of Manila's rows, under 15 districts, all read Manila.
    expect(new Set(joined.rows.filter((row) => row.town_code === MANILA).map((row) => row.town))).toEqual(new Set(['Manila']));
  });

  it("names a town PSGC's way when every row in it is listed under a city that plans from elsewhere", () => {
    const { labels, failures } = townLabels(new Map([['0000000004', { psgc: 'Northern Somewhere', listed: [] }]]));
    expect(Object.fromEntries(labels)).toEqual({ '0000000004': 'Northern Somewhere' });
    expect(failures).toEqual([]);
  });

  it('fails a town listed under several names when none is PSGC\'s, unless TOWN_LABELS names it', () => {
    const { labels, failures } = townLabels(
      new Map([
        ['0000000001', { psgc: 'Aborlan', listed: ['Rizal (Marcos)', 'Aborlan'] }],
        ['0000000002', { psgc: 'City of Danao', listed: ['Danao City'] }],
        ['0000000003', { psgc: 'Somewhere', listed: ['One', 'Two'] }],
        [MANILA, { psgc: 'City of Manila', listed: ['Tondo, Manila', 'Paco, Manila'] }],
      ]),
    );
    expect(Object.fromEntries(labels)).toEqual({ '0000000001': 'Aborlan', '0000000002': 'Danao City', [MANILA]: 'Manila' });
    expect(failures).toEqual([expect.stringContaining('town 0000000003 (Somewhere)')]);
  });
});

describe("cityTowns: each listed city's town (synthetic rows)", () => {
  const row = (city: string, town: string, prov = 'Test Province') => ({ city, prov, town });

  it('takes the town most of its clinics are in', () => {
    expect(cityTowns([row('Alpha', 'T1'), row('Alpha', 'T2'), row('Alpha', 'T2')]).get('Alpha|Test Province')).toBe('T2');
  });

  it("on a tie, takes the town whose clinics are all listed under the city, even when it isn't listed first", () => {
    // T1 also holds a clinic listed as Beta, so only T2's clinics are all listed as Alpha (Rizal (Marcos)'s case).
    expect(cityTowns([row('Alpha', 'T1'), row('Alpha', 'T2'), row('Beta', 'T1')]).get('Alpha|Test Province')).toBe('T2');
  });

  it("on a tie, keeps the first listed clinic's town when both towns, or neither, are all listed under it", () => {
    // Both (Kabuntalan (Tumbao)'s case).
    expect(cityTowns([row('Alpha', 'T1'), row('Alpha', 'T2')]).get('Alpha|Test Province')).toBe('T1');
    // Neither.
    expect(cityTowns([row('Alpha', 'T1'), row('Alpha', 'T2'), row('Beta', 'T1'), row('Gamma', 'T2')]).get('Alpha|Test Province')).toBe('T1');
  });

  it('keeps a province apart, and skips rows with no town', () => {
    const towns = cityTowns([row('Alpha', 'T1'), row('Alpha', 'T2', 'Other Province'), row('Alpha', '')]);
    expect(Object.fromEntries(towns)).toEqual({ 'Alpha|Test Province': 'T1', 'Alpha|Other Province': 'T2' });
  });
});

describe('typed places (the gazetteer) with the town points', () => {
  const abbreviations = read('data/place-abbreviations.json').abbreviations;
  const before = buildGazetteer(real.map(prepare), abbreviations);
  const after = buildGazetteer(joined.rows.map(prepare), abbreviations);
  const city = (gaz: GazEntry[], name: string, prov: string) => gaz.find((g) => g.kind === 'city' && g.name === name && g.prov === prov)!;

  it('has the same places, labels and abbreviations as before', () => {
    const shape = (gaz: GazEntry[]) => gaz.map((g) => [g.name, g.prov, g.kind, g.label, g.aka]);
    expect(shape(after)).toEqual(shape(before));
  });

  it('gives every city the town most of its clinics are in, and its point', () => {
    const cities = after.filter((g) => g.kind === 'city');
    expect(cities.every((g) => g.town)).toBe(true);
    for (const g of cities) {
      const clinics = joined.rows.filter((r) => r.city_municipality === g.name && r.province_or_city_group === g.prov);
      const inTown = clinics.filter((r) => r.town_code === g.town);
      expect(inTown.length * 2).toBeGreaterThanOrEqual(clinics.length);
      expect([g.lat, g.lng]).toEqual([inTown[0].lat, inTown[0].lng]);
    }
    // A province has none, except a city group named as a city with all its clinics in one town.
    expect(after.filter((g) => g.kind === 'prov' && g.town).map((g) => [g.name, g.town])).toEqual([
      ['City of Manila', MANILA],
      ['Lapu-Lapu City', '0731100000'],
      ['Malabon City', '1380400000'],
      ['Navotas City', '1380900000'],
      ['San Juan City', '1381400000'],
      ['Taguig City', '1381500000'],
    ]);
  });

  it("puts the City of Manila's 15 districts in one town", () => {
    const districts = after.filter((g) => g.kind === 'city' && g.prov === 'City of Manila');
    expect(districts).toHaveLength(15);
    expect(new Set(districts.map((g) => g.town))).toEqual(new Set([MANILA]));
  });

  it('on a tie, takes the town whose clinics are all listed under the city, else the first listed: Rizal (Marcos) and Kabuntalan (Tumbao)', () => {
    // The only listed cities with clinics in two towns, one clinic in each (the lead checked the data).
    const byCity = new Map<string, Row[]>();
    for (const r of joined.rows) byCity.set(`${r.city_municipality}|${r.province_or_city_group}`, [...(byCity.get(`${r.city_municipality}|${r.province_or_city_group}`) ?? []), r]);
    const split = [...byCity].filter(([, rows]) => new Set(rows.map((r) => r.town_code)).size > 1).map(([id, rows]) => [id, rows.map((r) => r.source_row)]);
    expect(split).toEqual([
      ['Rizal (Marcos)|Palawan', [1152, 1167]],
      ['Kabuntalan (Tumbao)|Maguindanao del Norte', [2046, 2049]],
    ]);
    // Rizal (Marcos): Aborlan's other clinics are listed as Aborlan, so the city is Dr. Jose P. Rizal,
    // where its own clinic is (row 1167), and sits at that town's point.
    const rizal = city(after, 'Rizal (Marcos)', 'Palawan');
    expect(rizal.town).toBe('1705323000');
    const own = joined.rows.find((r) => r.source_row === 1167)!;
    expect([rizal.lat, rizal.lng]).toEqual([own.lat, own.lng]);
    // Kabuntalan (Tumbao): both towns' clinics are all listed under it, so the first listed clinic's town, Kabuntalan.
    expect(city(after, 'Kabuntalan (Tumbao)', 'Maguindanao del Norte').town).toBe('1908706000');
  });

  it('finds the same place for each typed text as before: every label, and addresses in Metro Manila (the 30 km rule)', () => {
    const same = (text: string) => expect([text, matchPlace(text, after)?.label ?? null]).toEqual([text, matchPlace(text, before)?.label ?? null]);
    for (const g of after) same(g.label);
    for (const text of [
      // place-match.test.ts's texts with "Metro Manila", "NCR" or ", Manila", where the first reading's place is
      // checked against the City of Manila's: 30 km, or the 25 km ring.
      'Diliman, Quezon, Metro Manila',
      'East Avenue, Diliman, Brgy. Pinyahan, Quezon, Metro Manila',
      'Diliman, Quezon, NCR',
      'Quezon Ave., Metro Manila',
      'Makati Ave., Metro Manila',
      'Pasig Blvd, Pasig, Metro Manila',
      '425 Pasig Blvd., Brgy. Bagong Ilog, Pasig, Metro Manila',
      'Caloocan Ave., Caloocan, Metro Manila',
      'Brgy. Caloocan, Caloocan, Metro Manila',
      'Cubao, Metro Manila',
      'BGC, Metro Manila',
      'Alabang, Metro Manila',
      'Brgy. Bagumbayan, Metro Manila',
      'Quezon City, Metro Manila',
      'Brgy. San Jose, Quezon',
      'Cubao, Quezon',
      'Brgy. San Isidro, Rizal, Metro Manila',
      'Brgy. Malate, Metro Manila',
      'Pasig, Santa Lucia, Metro Manila',
      'Makati, Manila',
      'Brgy. San Isidro, Marikina, Manila',
      '123 Mabini St., Malate, Manila',
      'Dagupan Health Center, Tondo, Manila',
      'San Miguel City of Manila',
      'Brgy. 105, Ermita',
      'Manila',
      'Metro Manila',
      'NCR',
      'Taguig',
      'Brgy. Western Bicutan, Taguig',
    ])
      same(text);
  });

  it("doesn't move any place across matchPlace's 25 km ring around the City of Manila", () => {
    const metro = (gaz: GazEntry[]) => gaz.find((g) => g.kind === 'prov' && g.key2 === 'manila')!;
    const inside = (gaz: GazEntry[]) => gaz.filter((g) => km(g, metro(gaz)) <= 25).map((g) => g.label);
    expect(inside(after)).toEqual(inside(before));
  });
});

// The boundaries come from the map package, which stays out of the repository. Set TBPH_MAP_PACKAGE
// to its prototype folder (the one with towns.topo.json and clinics.json) to run these. Without it
// they are skipped, and the title says so; set to a folder without those files, the file fails.
const PACKAGE = process.env.TBPH_MAP_PACKAGE ?? '';
const PACKAGE_FILES = ['towns.topo.json', 'clinics.json'].map((name) => joinPath(PACKAGE, name));
if (PACKAGE && !PACKAGE_FILES.every((file) => existsSync(file))) {
  throw new Error(`TBPH_MAP_PACKAGE=${PACKAGE}: no ${PACKAGE_FILES.filter((file) => !existsSync(file)).join(' or ')}`);
}
describe.skipIf(!PACKAGE)(PACKAGE ? "with the map package's boundaries (TBPH_MAP_PACKAGE)" : "with the map package's boundaries: SKIPPED, TBPH_MAP_PACKAGE isn't set", () => {
  const topo = PACKAGE ? read(PACKAGE_FILES[0]) : null;
  const clinics = PACKAGE ? read(PACKAGE_FILES[1]) : null;
  const towns = PACKAGE ? decodeTowns(topo) : new Map();

  it("puts every town's point inside its town", () => {
    const outside = clinicTowns.rows.filter((e) => !insideTown(e, towns.get(e.town_code))).map((e) => e.town_code);
    expect(outside).toEqual([]);
  });

  it('is what scripts/import-clinic-towns.mjs writes from the package today', () => {
    const { rows } = buildClinicTowns(real, clinics, towns);
    expect(rows).toEqual(clinicTowns.rows);
  });
});
