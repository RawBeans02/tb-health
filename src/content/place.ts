// Place: the shareable place page (README:213–220, Place.dc.html). Actions, chips and
// footnotes are in care.ts.
import { pack, ui, type Dict } from './types.ts';

const file = 'Place.dc.html';

export const place = {
  missing: ui("This place isn't on the list.", 'Wala sa listahan ang lugar na ito.', file),
  services: ui('Services', 'Mga serbisyo', file),
  details: ui('Details', 'Mga detalye', file),
  hoursLabel: ui('Hours', 'Oras', file),
  phoneLabel: ui('Phone', 'Telepono', file),
  regionLabel: pack('Region', 'Rehiyon', 457),
  accrLabel: ui('Accreditation until', 'Accredited hanggang', file),
  // V39: shown under "Accreditation until" once that date is before today in Asia/Manila
  // (PlaceDetails decides it in the browser; src/lib/place-details.ts has the rule). V41's words.
  accrPassed: {
    en: "PhilHealth's list of 30 September 2026 shows this clinic accredited until {date}. We have not loaded a newer list yet. Call before you go.",
    fil: 'Ayon sa listahan ng PhilHealth noong 30 Setyembre 2026, accredited ang klinikang ito hanggang {date}. Wala pa kaming mas bagong listahan. Tumawag bago pumunta.',
    origin: 'ui',
    src: ['decision:V41', 'decision:V41'],
    flags: ['FIL-REVIEW'],
    note: "V41 (7 Dec 2026): the design chat's words, which say only what the list shows, in place of V39's \"so check by phone that the clinic renewed its accreditation\". {date} is the clinic's accreditation date. The list's date is typed in, and tests/unit/list-date.test.ts holds it to the list.",
  },
  hoursNotListed: ui('Not listed. Call first.', 'Walang nakalista. Tumawag muna.', file),
  offlinePlace: ui("You're offline. Showing the saved details for this center.", 'Wala kang koneksiyon. Ipinapakita ang naka-save na detalye ng center na ito.', file),
  install: ui('Save TB PH to your home screen for next time.', 'I-save ang TB PH sa home screen mo para sa susunod.', file),
  // V40: under the clinic's name, after today's sector words and " · " (place-details.ts sectorLine).
  inTown: {
    en: 'in {town}',
    fil: 'sa {town}',
    origin: 'ui',
    src: ['decision:V40', 'decision:V40'],
    flags: ['FIL-REVIEW'],
    note: 'V40 (7 Dec 2026): the boards show "Government (free TB care) · in Quezon City". {town} is the town the list names (Place.town).',
  },
  // V40: the place page's data note, for a clinic with a town; care.dataNote stays on Home and the
  // list, and here for a place with none (synthetic rows).
  dataNoteTown: {
    en: "Facility details come from PhilHealth. The pin sits inside {town}, not at the clinic's address. If a number doesn't work, contact your city or municipal health office.",
    fil: 'Galing sa PhilHealth ang detalye ng mga pasilidad. Nasa loob ng {town} ang pin, hindi sa mismong address ng klinika. Kung hindi gumagana ang numero, makipag-ugnayan sa inyong city o municipal health office.',
    origin: 'override',
    src: ['decision:V40', 'decision:V40'],
    flags: ['FIL-REVIEW'],
    note: 'Pack :467 (EN and FIL): "Facility details come from PhilHealth. If a number doesn\'t work, contact your city or municipal health office." V40 (7 Dec 2026) puts the package\'s sentence between the pack\'s two, on the place page. {town} is the town the list names (Place.town).',
  },
} satisfies Dict;
