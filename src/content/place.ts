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
  // (PlaceDetails decides it in the browser; src/lib/place-details.ts has the rule).
  accrPassed: {
    en: 'This date has passed. The list is from 30 September 2026, so check by phone that the clinic renewed its accreditation.',
    fil: 'Lumipas na ang petsang ito. Update noong 30 Setyembre 2026 ang listahan, kaya tumawag muna para kumpirmahin kung na-renew ng clinic ang accreditation nito.',
    origin: 'ui',
    src: ['decision:V39', 'decision:V39'],
    flags: ['FIL-REVIEW'],
    note: "V39 (6 Dec 2026): the English is the v3.5 package's place-page note, which the owner kept (\"Yes, keep it\"); the Filipino is the lead's draft (JR-NOTE-BRIEF, 7 Dec 2026). The date is the list's, as the package gives it.",
  },
  hoursNotListed: ui('Not listed. Call first.', 'Walang nakalista. Tumawag muna.', file),
  offlinePlace: ui("You're offline. Showing the saved details for this center.", 'Wala kang koneksiyon. Ipinapakita ang naka-save na detalye ng center na ito.', file),
  install: ui('Save TB PH to your home screen for next time.', 'I-save ang TB PH sa home screen mo para sa susunod.', file),
} satisfies Dict;
