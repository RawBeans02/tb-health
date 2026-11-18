// Strings for facility rows and stops, shared by Home, Places and Place (tbph-core.js STR,
// README:180–195, pack §5). {placeholders} are filled by the caller.
import { pack, ui, type Dict } from './types.ts';

const core = 'tbph-core.js';

export const care = {
  svc_xray: ui('Chest X-ray', 'Chest X-ray', core),
  svc_test: ui('TB test (sputum)', 'TB test (plema)', core),
  svc_meds: ui('Free TB medicines', 'Libreng gamot sa TB', core),
  stopTitle_xray: ui('Get a chest X-ray', 'Magpa-chest X-ray', core, ['REVIEW']),
  stopTitle_test: ui('Give a sputum sample for a TB test', 'Magbigay ng plema para sa TB test', core, ['REVIEW']),
  stopTitle_meds: ui('Start free TB medicines', 'Simulan ang libreng gamot sa TB', core, ['REVIEW']),
  // Q3: the stop titles (above) and explanations ship flagged [REVIEW], with Learn L6, for
  // the clinical review (B23: the Q3 quote "Get a chest X-ray…" is a title). The explanations are
  // Design v2's shorter ones: the owner answered "Yes, ship them" on 18 Nov 2026, still flagged
  // for the clinical review (the lead records it as V31).
  stopText_xray: {
    ...ui(
      'An X-ray shows whether your lungs need a closer look. PhilHealth YAKAP covers it for registered members.',
      'Ipinapakita ng X-ray kung kailangang suriing mabuti ang iyong baga. Sakop ito ng PhilHealth YAKAP para sa mga rehistradong miyembro.',
      core,
      ['REVIEW'],
    ),
    note: "Design v2's shorter copy, shipped on the owner's answer of 18 Nov 2026 (V31): tbph-core.js:178 (EN), :199 (FIL).",
  },
  stopText_test: {
    ...ui(
      "A rapid test checks for TB. It's free, and many health centers send your sample to the lab for you.",
      'Tinitingnan ng mabilis na test kung may TB. Libre ito, at maraming health center ang nagpapadala ng iyong sample sa laboratoryo.',
      core,
      ['REVIEW'],
    ),
    note: "Design v2's shorter copy, shipped on the owner's answer of 18 Nov 2026 (V31): tbph-core.js:179 (EN), :200 (FIL).",
  },
  stopText_meds: {
    ...ui(
      'A TB-DOTS center gives you free medicines and checks on you until you finish, usually in 6 months.',
      'Bibigyan ka ng TB-DOTS center ng libreng gamot at susubaybayan ka hanggang matapos, karaniwang sa loob ng 6 na buwan.',
      core,
      ['REVIEW'],
    ),
    note: "Design v2's shorter copy, shipped on the owner's answer of 18 Nov 2026 (V31): tbph-core.js:180 (EN), :201 (FIL).",
  },
  status_yes: ui('Offers this', 'Mayroon nito', core),
  status_referral: ui('Collects your sample or refers you', 'Kumukuha ng sample o nagre-refer', core),
  status_unknown: ui('Call to confirm', 'Tumawag para kumpirmahin', core),
  commute: {
    en: 'Commute directions',
    fil: 'Paano mag-commute',
    origin: 'override',
    src: ['readme:219', 'proto:tbph-core.js'],
    flags: ['FIL-REVIEW'],
    note: 'Pack :462 says "Get directions" / "Paano pumunta".',
  },
  walk: ui('Walk', 'Lakad', core),
  drive: ui('Drive', 'Sasakyan', core),
  sakay: {
    en: 'Copy address for Sakay.ph',
    fil: 'Kopyahin ang address para sa Sakay.ph',
    origin: 'override',
    src: ['readme:219', 'proto:tbph-core.js'],
    flags: ['FIL-REVIEW'],
    note: 'Pack :463 says "Copy address" / "Kopyahin ang address".',
  },
  copied: ui('Copied. Paste it into Sakay.ph.', 'Nakopya na. I-paste ito sa Sakay.ph.', core),
  copyFail: ui('Copy this address into Sakay.ph:', 'Kopyahin ang address na ito sa Sakay.ph:', core),
  call: {
    en: 'Call before you go',
    fil: 'Tumawag bago pumunta',
    origin: 'override',
    src: ['readme:219', 'proto:tbph-core.js'],
    flags: ['FIL-REVIEW'],
    note: 'Pack :461 says "Call" / "Tumawag".',
  },
  backRoute: ui('Back to your route', 'Bumalik sa iyong daan', core),
  stopOf: ui("You're at stop {n} of {m}", 'Hintuan {n} sa {m}', core),
  gov: pack('Government (free TB care)', 'Pampubliko (libreng gamutan sa TB)', 464),
  priv: pack('Private (fees may apply)', 'Pribado (maaaring may bayad)', 465),
  hours: ui('Hours: {hours}', 'Oras: {hours}', core),
  // V3, V6: the v8 prototype's wording, without the em dash.
  noHours: ui('Hours not listed. Call first.', 'Walang nakalistang oras. Tumawag muna.', core),
  rule: { ...ui('A service shows as available only when it is confirmed.', 'Lumalabas lang na mayroon ang serbisyo kapag kumpirmado ito.', core), note: "Design v2's shorter copy (V30): tbph-core.js:186 (EN), :207 (FIL)." },
  far: ui('Nothing within 10 km. Showing the nearest places in your province.', 'Walang malapit sa loob ng 10 km. Ipinapakita ang pinakamalapit sa inyong probinsiya.', core),
  noXray: {
    ...ui('No confirmed X-ray site near you yet. Your nearest TB-DOTS center can refer you.', 'Wala pang kumpirmadong X-ray site malapit sa iyo. Maaari kang i-refer ng pinakamalapit na TB-DOTS center.', core),
    note: "Design v2's shorter copy (V30): tbph-core.js:188 (EN), :209 (FIL).",
  },
  dataNote: pack(
    "Facility details come from PhilHealth. If a number doesn't work, contact your city or municipal health office.",
    'Galing sa PhilHealth ang detalye ng mga pasilidad. Kung hindi gumagana ang numero, makipag-ugnayan sa inyong city o municipal health office.',
    467,
  ),
  seeMore: ui('See more places', 'Tingnan ang iba pang lugar', core),
  myLoc: ui('My location', 'Ang aking lokasyon', core),
  approxPins: ui(
    'Sample data: places are pinned at approximate city centres, so distances are approximate.',
    'Halimbawang datos: nakalagay ang mga lugar sa tinatayang gitna ng lungsod, kaya tinatayang layo lang ang ipinapakita.',
    core,
  ),
  /** "about 3 km": distances that aren't exact (src/lib/core/geo.ts distanceLabel). */
  about: ui('about {km}', 'mga {km}', core),
} satisfies Dict;
