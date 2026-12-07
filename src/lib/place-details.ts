// A place's Details rows (README:216): built at build time on each place page, and in the
// browser by the offline place shell, so both read the same. And the rule for the note under
// a passed accreditation date (V39), which PlaceDetails applies in the browser.
import { fill } from '../content/types.ts';
import type { Place } from './core/facility.ts';
import { formatDate } from './format-date.ts';
import type { Lang } from './i18n.ts';

interface Labels {
  hoursLabel: string;
  hoursNotListed: string;
  phoneLabel: string;
  regionLabel: string;
  accrLabel: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** V40: under the name, today's sector words, then " · in {town}" for a place with a town. */
export function sectorLine(p: Place, t: { gov: string; priv: string; inTown: string }): string {
  const sector = p.gov ? t.gov : t.priv;
  return p.town ? `${sector} · ${fill(t.inTown, { town: p.town })}` : sector;
}

/** V40: the place page's data note names the town its pin sits in; with no town, the pack's note. */
export function placeDataNote(p: Place, t: { dataNote: string; dataNoteTown: string }): string {
  return p.town ? fill(t.dataNoteTown, { town: p.town }) : t.dataNote;
}

export function placeDetails(p: Place, t: Labels, lang: Lang): { label: string; value: string }[] {
  return [
    { label: t.hoursLabel, value: p.hours || t.hoursNotListed },
    ...(p.phone ? [{ label: t.phoneLabel, value: p.phone }] : []),
    // DOH's region (V39, V40), or PhilHealth's for a row without one (synthetic).
    { label: t.regionLabel, value: p.dohRegion || p.region || p.code },
    ...(ISO_DATE.test(p.accr) ? [{ label: t.accrLabel, value: formatDate(p.accr, lang) }] : []),
  ];
}

/**
 * The date in Asia/Manila at `now`, as yyyy-mm-dd, whatever the visitor's own time zone.
 * Manila is UTC+8 all year (the Philippines keeps no daylight saving), so this needs no
 * time-zone data; a unit test checks it against Intl's Asia/Manila.
 */
export function manilaDate(now: Date): string {
  return new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * V39: an accreditation date has passed once it is before today in Asia/Manila. On the
 * date itself it hasn't. A place with no date shown (not yyyy-mm-dd) never has. The place
 * page decides it in the browser, since its pages are built ahead of time.
 */
export function accrPassed(accr: string, now: Date): boolean {
  return ISO_DATE.test(accr) && accr < manilaDate(now);
}
