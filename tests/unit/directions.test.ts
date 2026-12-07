// Directions never use a town point (V39, V40; the lead's brief, task 2). A town point is inside the
// clinic's town, not at the clinic, so no place is precise and directionsUrl searches by the
// clinic's name and address, for all three buttons, on every row of the joined list.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { joinTowns } from '../../scripts/prepare-data.mjs';
import { prepare, type FacilityRow, type Place } from '../../src/lib/core/facility.ts';
import { directionsUrl, type TravelMode } from '../../src/lib/core/links.ts';

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const { rows, failures } = joinTowns(read('data/tb-dots-facilities.json').facilities, read('data/clinic-towns.json'));
const places: Place[] = (rows as FacilityRow[]).map((row) => prepare(row));
const MODES: TravelMode[] = ['transit', 'walking', 'driving'];
const destination = (url: string) => new URL(url).searchParams.get('destination') ?? '';

describe('directions with the town points', () => {
  it('joined all 2,097 rows', () => {
    expect(failures).toEqual([]);
    expect(places).toHaveLength(2097);
  });

  it('never put coordinates in a directions link', () => {
    const withCoordinates = places.flatMap((p) => MODES.map((mode) => directionsUrl(p, mode))).filter((url) => /-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+/.test(destination(url)));
    expect(withCoordinates).toEqual([]);
    for (const p of places) for (const mode of MODES) expect(directionsUrl(p, mode)).not.toContain(encodeURIComponent(`${p.lat},${p.lng}`));
  });

  it("search by the clinic's name and address as listed", () => {
    for (const p of places) {
      expect(destination(directionsUrl(p, 'transit'))).toBe([p.raw, p.rawStreet, p.city, p.prov, 'Philippines'].filter(Boolean).join(', '));
    }
  });
});
