// Places: the full list (README:202–211, Places.dc.html, pack §5). Row strings are in care.ts,
// the location field's in home.ts.
import { pack, ui, type Dict } from './types.ts';

const file = 'Places.dc.html';

export const places = {
  heading: ui('Find TB care near you', 'Hanapin ang gamutan malapit sa iyo', file),
  // Design v2's shorter intro (V30), from the prototype: an override, as the pack's (:449, :450)
  // is the longer one.
  intro: {
    en: 'PhilHealth-accredited TB-DOTS clinics, updated 30 September 2026. Call ahead to confirm hours.',
    fil: 'Mga TB-DOTS clinic na accredited ng PhilHealth, update noong 30 Setyembre 2026. Tumawag muna para kumpirmahin ang oras.',
    origin: 'override',
    src: [`proto:${file}`, `proto:${file}`],
    flags: ['FIL-REVIEW'],
    note: "Design v2's shorter copy (V30): Places.dc.html:203 (EN), :204 (FIL). Pack :449 and :450 have the longer intro (\"TB testing and treatment are free at public health centers and TB-DOTS centers. This list shows…\").",
  },
  offline: ui("You're offline. Showing the saved list of centers.", 'Wala kang koneksiyon. Ipinapakita ang naka-save na listahan ng mga center.', file),
  filters: ui('Filters', 'Mga filter', file),
  filtersCount: {
    en: 'Filters ({n})',
    fil: 'Mga filter ({n})',
    origin: 'ui',
    src: ['derived', 'derived'],
    flags: ['FIL-REVIEW'],
    note: "The prototype builds it in code: t.filters + ' (' + n + ')' (Places.dc.html:375).",
  },
  done: ui('Done', 'Tapos na', file),
  search: pack('Search by city, municipality or facility name', 'Maghanap ayon sa lungsod, bayan o pangalan ng pasilidad', 456),
  region: pack('Region', 'Rehiyon', 457),
  prov: pack('Province or city', 'Probinsiya o lungsod', 458),
  allRegions: ui('All regions', 'Lahat ng rehiyon', file),
  allProv: ui('All provinces and cities', 'Lahat ng probinsiya at lungsod', file),
  type: ui('Type', 'Uri', file),
  all: ui('All', 'Lahat', file),
  type_gov: pack('Government', 'Pampubliko', 459),
  type_priv: pack('Private', 'Pribado', 459),
  clear: ui('Clear filters', 'I-clear ang mga filter', file),
  service: ui('Service', 'Serbisyo', file),
  seg_xray: ui('Chest X-ray', 'Chest X-ray', file),
  seg_test: ui('TB test', 'TB test', file),
  seg_meds: ui('Free medicines', 'Libreng gamot', file),
  view: ui('View', 'Ipakita', file),
  list: ui('List', 'Listahan', file),
  map: ui('Map', 'Mapa', file),
  sortDist: ui('Sort by distance', 'Ayusin ayon sa layo', file),
  // V40: the count line. "{n} places" replaces the pack's "{n} centers" (an override).
  count: {
    en: '{n} places',
    fil: '{n} lugar',
    origin: 'override',
    src: ['decision:V40', 'decision:V40'],
    flags: ['FIL-REVIEW'],
    note: 'Pack :460 (EN and FIL): "{n} centers" / "{n} na center". V40 (7 Dec 2026): the design chat\'s count line, as on the boards.',
  },
  countOne: {
    en: '1 place',
    fil: '1 lugar',
    origin: 'ui',
    src: ['decision:V40', 'decision:V40'],
    flags: ['FIL-REVIEW'],
    note: "V40 (7 Dec 2026): the count line for one place, in place of the prototype's \"1 center\" (Places.dc.html).",
  },
  // V40: after the count, lighter, when a typed town's places come first (Places.tsx).
  townFirst: {
    en: 'your town first',
    fil: 'una ang bayan mo',
    origin: 'ui',
    src: ['decision:V40', 'decision:V40'],
    flags: ['FIL-REVIEW'],
    note: 'V40 (7 Dec 2026): after the count and " · ", lighter, as on the boards. For the reviewer, V40: "bayan" must cover cities too.',
  },
  // V40: a row in the typed town, before " · " and today's sector words ("In Quezon City · Government
  // (free TB care)" on the boards). {town} is the row's town as the list names it (Place.town).
  rowInTown: {
    en: 'In {town}',
    fil: 'Sa {town}',
    origin: 'ui',
    src: ['decision:V40', 'decision:V40'],
    flags: ['FIL-REVIEW'],
    note: "V40 (7 Dec 2026): only for a row whose town code is the typed place's town (never by name: 219 of the 1,256 towns share a name).",
  },
  // V40: every other row's distance, between town points, or from the person after "Use my location".
  // Home keeps care.about ("The nearest is {distance} away.").
  aboutAway: {
    en: 'about {km} away',
    fil: 'mga {km} ang layo',
    origin: 'ui',
    src: ['decision:V40', 'decision:V40'],
    flags: ['FIL-REVIEW'],
    note: 'V40 (7 Dec 2026): {km} carries its unit ("12 km"), so the design chat\'s "about {km} km away" drops one "km".',
  },
  empty: pack(
    'No centers match your search. Try a nearby city, or clear the filters.',
    'Walang tumugma sa hinanap mo. Subukan ang kalapit na lungsod, o i-clear ang mga filter.',
    466,
  ),
  more: ui('Show more centers ({n} left)', 'Ipakita pa ang ibang center ({n} pa)', file),
  mapLoading: ui('Loading map…', 'Kinukuha ang mapa…', file),
  mapError: ui('The map could not be loaded. Check your connection and try again.', 'Hindi ma-load ang mapa. Tingnan ang inyong koneksiyon at subukang muli.', file),
  sample: ui(
    'Sample list: {n} of about 2,100 accredited centers, from {r} regions. The full list replaces it before launch.',
    'Halimbawang listahan: {n} sa mga 2,100 accredited na center, mula sa {r} rehiyon. Papalitan ito ng buong listahan bago ilunsad.',
    file,
  ),
  // V40: under the list, in place of care.rule (today's first sentence, kept in both languages).
  // Home and the place page keep care.rule.
  listNote: {
    en: 'A service shows as available only when it is confirmed. Each place is pinned inside its town or city, not at its address, so distances are to the town, not to the clinic.',
    fil: 'Lumalabas lang na mayroon ang serbisyo kapag kumpirmado ito. Ang pin ng bawat lugar ay nasa loob ng bayan o lungsod nito, hindi sa mismong address. Kaya ang layo ay hanggang sa bayan, hindi hanggang sa klinika.',
    origin: 'ui',
    src: ['decision:V40', 'decision:V40'],
    flags: ['FIL-REVIEW'],
    note: "V40 (7 Dec 2026): the list note, care.rule's sentence (tbph-core.js:186 and :207) and the design chat's corrected ending. The places are pinned at their towns' points (data/clinic-towns.json).",
  },
} satisfies Dict;
