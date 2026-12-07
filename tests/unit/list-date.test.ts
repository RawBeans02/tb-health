// V41: the clinic list's date is typed once (src/lib/list-date.ts), and the place page's
// passed-date note has it in its words. Both are held to the list here, so a refresh that
// changes the list fails until the date and the note's words move with it.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { about } from '../../src/content/about.ts';
import { place } from '../../src/content/place.ts';
import { WHO_ACCESSED, WHO_REPORT_YEAR } from '../../src/lib/dates.ts';
import { formatDate } from '../../src/lib/format-date.ts';
import { LIST_DATE } from '../../src/lib/list-date.ts';
import { VERSION } from '../../src/lib/version.ts';

const rows = (file: string): { source_updated: string }[] => JSON.parse(readFileSync(file, 'utf8')).facilities;

describe("the clinic list's date (V41)", () => {
  for (const file of ['data/tb-dots-facilities.json', 'data/tb-dots-facilities-SAMPLE.json']) {
    it(`is every row's source_updated in ${file}`, () => {
      const dates = new Set(rows(file).map((r) => r.source_updated));
      expect([...dates]).toEqual([LIST_DATE]);
    });
  }

  it('is the date in the passed-date note, in English and Filipino', () => {
    expect(formatDate(LIST_DATE, 'en')).toBe('30 September 2026');
    expect(place.accrPassed.en).toContain(`list of ${formatDate(LIST_DATE, 'en')} shows`);
    expect(place.accrPassed.fil).toContain(`noong ${formatDate(LIST_DATE, 'fil')},`);
  });

  it('is filled into About and the source line, never typed', () => {
    for (const s of [about.updatesText, about.srcClinics]) {
      for (const text of [s.en, s.fil]) {
        expect(text).toContain('{listDate}');
        expect(text).not.toMatch(/\b20\d\d-\d\d-\d\d\b|September|Setyembre/);
      }
    }
  });
});

describe("the WHO source line's year and date (V41)", () => {
  it('come from the data pack: the 2025 report, taken on an ISO date', () => {
    expect(WHO_REPORT_YEAR).toBe('2025');
    expect(WHO_ACCESSED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('the version About shows (V41)', () => {
  it('is a release number, V[major].[minor].[fix]', () => {
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
