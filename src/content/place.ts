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
} satisfies Dict;
