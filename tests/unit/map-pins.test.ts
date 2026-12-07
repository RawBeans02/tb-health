// The Places map's pins (V39, V40; the lead's brief, task 6): one per town, the prototype's size
// and count rule, and a 44 px tap area that never lets a neighbour take a tap on a pin's disc.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { joinTowns } from '../../scripts/prepare-data.mjs';
import { prepare, type FacilityRow } from '../../src/lib/core/facility.ts';
import { COUNT_RADIUS, HIT_RADIUS, pickPin, pinRadius, townPins } from '../../src/lib/map-pins.ts';

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const clinicTowns = read('data/clinic-towns.json');
const listed = (path: string) => (joinTowns(read(path).facilities, clinicTowns).rows as FacilityRow[]).map((row) => ({ p: prepare(row), d: null }));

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

describe('pin size and count (the prototype: radiusOf, drawPins)', () => {
  it('is min(3 + 1.9 × √n, 17) px', () => {
    expect(pinRadius(1)).toBeCloseTo(4.9);
    expect(pinRadius(4)).toBeCloseTo(6.8);
    expect(pinRadius(54)).toBeLessThan(17);
    expect(pinRadius(55)).toBe(17);
    expect(pinRadius(400)).toBe(17);
  });

  it('writes the count from 10 places: radius 9 px or more', () => {
    expect(pinRadius(9)).toBeLessThan(COUNT_RADIUS);
    expect(pinRadius(10)).toBeGreaterThanOrEqual(COUNT_RADIUS);
  });
});

describe('townPins', () => {
  it('puts each town in one pin, biggest first, its places in the list order', () => {
    const a = (id: string) => ({ p: prepare(row({ id, town_code: '0000000001', town: 'Alpha', lat: 15, lng: 121 })), d: null });
    const b = (id: string) => ({ p: prepare(row({ id, town_code: '0000000002', town: 'Beta', lat: 16, lng: 120 })), d: null });
    const pins = townPins([b('B1'), a('A1'), a('A2'), b('B2'), a('A3')]);
    expect(pins.map((pin) => pin.places.map((p) => p.id))).toEqual([['A1', 'A2', 'A3'], ['B1', 'B2']]);
    expect(pins.map((pin) => [pin.lat, pin.lng])).toEqual([[15, 121], [16, 120]]);
    expect(pins[0].r).toBe(pinRadius(3));
  });

  it('skips places with no point, and pins a place with no town at its own point', () => {
    const pins = townPins([
      { p: prepare(row({ id: 'S1', lat: 15, lng: 121 })), d: null },
      { p: prepare(row({ id: 'S2', lat: 15, lng: 121 })), d: null },
      { p: prepare(row({ id: 'S3', lat: 14, lng: 121 })), d: null },
      { p: prepare(row({ id: 'S4', lat: null, lng: null })), d: null },
    ]);
    expect(pins.map((pin) => pin.places.map((p) => p.id))).toEqual([['S1', 'S2'], ['S3']]);
  });

  it('gives the sample 44 pins and the full list 1,256, one per town', () => {
    const sample = townPins(listed('data/tb-dots-facilities-SAMPLE.json'));
    expect(sample).toHaveLength(44);
    expect(sample.filter((pin) => pin.r >= COUNT_RADIUS).map((pin) => pin.places.length)).toEqual([16, 11]);
    const real = townPins(listed('data/tb-dots-facilities.json'));
    expect(real).toHaveLength(1256);
    expect(real.reduce((n, pin) => n + pin.places.length, 0)).toBe(2097);
    for (const pin of real) expect(new Set(pin.places.map((p) => p.townCode))).toEqual(new Set([pin.places[0].townCode]));
    // Unfiltered: 19 towns with 10 places or more carry a count; one, Quezon City (74), is at 17 px.
    expect(real.filter((pin) => pin.r >= COUNT_RADIUS)).toHaveLength(19);
    expect(real.filter((pin) => pin.r === 17).map((pin) => [pin.places[0].town, pin.places.length])).toEqual([['Quezon City', 74]]);
    expect(real.every((pin, i) => i === 0 || real[i - 1].r >= pin.r)).toBe(true);
  });
});

describe('pickPin: a 44 px tap area', () => {
  it('reaches every pin from 22 px away, however small, and no farther than its disc or 22 px', () => {
    for (const n of [1, 2, 5, 9, 10, 30, 100]) {
      const r = pinRadius(n) + 0.75;
      expect(pickPin([{ distance: HIT_RADIUS, r }])).toBe(0);
      expect(pickPin([{ distance: Math.max(r, HIT_RADIUS) + 0.5, r }])).toBe(-1);
    }
  });

  it("gives a tap on a pin's own disc to that pin, not a smaller neighbour drawn after it", () => {
    // A 17 px pin, and a 4.9 px one 15 px away, drawn after it (smaller pins go on top).
    expect(pickPin([{ distance: 0, r: 17.75 }, { distance: 15, r: 5.65 }])).toBe(0);
  });

  it('gives a tap on overlapping discs to the one on top, and off the discs to the nearest edge', () => {
    expect(pickPin([{ distance: 3, r: 17.75 }, { distance: 2, r: 5.65 }])).toBe(1);
    expect(pickPin([{ distance: 20, r: 17.75 }, { distance: 10, r: 5.65 }])).toBe(0);
    expect(pickPin([{ distance: 21, r: 5.65 }, { distance: 12, r: 5.65 }])).toBe(1);
    expect(pickPin([])).toBe(-1);
  });
});
