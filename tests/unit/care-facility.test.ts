// My care's facility names (src/lib/care/facility.ts; phase D's D10, DB9): the same file and the
// same names as the Places pages, without importing their code into a care island.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FACILITIES_PATH, facilityName, facilityTitle } from '../../src/lib/care/facility.ts';
import { FACILITIES_URL } from '../../src/lib/core/data.ts';
import { titleCase } from '../../src/lib/core/text.ts';

// The committed lists prepare-data builds public/data/facilities.json from: the real one and the sample.
const names = ['data/tb-dots-facilities.json', 'data/tb-dots-facilities-SAMPLE.json'].flatMap(
  (path) => (JSON.parse(readFileSync(path, 'utf8')) as { facilities: { name: string }[] }).facilities.map((row) => row.name),
);

describe("a health worker's facility (DB9)", () => {
  it('reads the file the Places pages read', () => {
    expect(FACILITIES_PATH).toBe(FACILITIES_URL);
  });

  it('names every facility as the Places pages do', () => {
    expect(names.length).toBeGreaterThan(90);
    for (const name of names) expect(facilityTitle(name), name).toBe(titleCase(name));
    for (const text of ['ST. LUKE’S MEDICAL CENTER', 'RHU II (TB-DOTS)', 'A.B.C. 1ST CLINIC', 'center of the city', '', null]) expect(facilityTitle(text)).toBe(titleCase(text));
  });

  it('finds a facility by id in the built file, and gives null for an unknown id', async () => {
    const file = { facilities: [{ id: 'sample-health-center-1', name: 'SAMPLE RURAL HEALTH UNIT II' }] };
    const ok = (async () => new Response(JSON.stringify(file))) as unknown as typeof fetch;
    expect(await facilityName('sample-health-center-1', ok)).toBe('Sample Rural Health Unit II');
    expect(await facilityName('no-such-facility', ok)).toBeNull();
  });
});
