// About (README:244–245; About.dc.html). The pack has no About copy, so the strings are the
// prototype's; bracketed stand-ins are flagged PLACEHOLDER. The privacy row on outside
// services comes from the owner (Q5); the 1555 note is the owner's wording (V4). The
// prototype's "Our partners" and "Medical review" sections are left out for launch (A1), the
// lede names the group (A2), and there is no Contact section or contact email (A3).
import { ui, type Dict } from './types.ts';

const file = 'About.dc.html';

export const about = {
  h1: ui('About', 'Tungkol sa amin', file),
  lede: {
    en: 'TB PH is a TB awareness project by Amazing Research Labs, a team of researchers and data scientists. We turn public TB data into clear information about TB, testing and where to get care.',
    fil: 'Ang TB PH ay proyekto para sa kamalayan sa TB ng Amazing Research Labs, isang pangkat ng mga mananaliksik at data scientist. Ginagawa naming malinaw na impormasyon ang pampublikong datos tungkol sa TB, sa pagsusuri, at kung saan puwedeng magpagamot.',
    origin: 'decision',
    src: ['decision:V41', 'decision:V41'],
    flags: ['FIL-REVIEW'],
    note: 'The prototype\'s lede with the owner\'s facts (A2, 9 Nov 2026): the group is Amazing Research Labs, and "working with partner hospitals that care for people with TB" is dropped (no partners are named at launch, A1). Its second sentence is the design chat\'s, without the outcome claim (V41, 7 Dec 2026; MC21 and MC22).',
  },

  disclaimer: ui('Disclaimer', 'Paalala', file),
  disclaimerText: ui(
    'This website provides general health information and does not replace a consultation with a doctor or health worker. The symptom checker does not diagnose TB. Only a medical test can. In an emergency, call 911.',
    'Pangkalahatang impormasyong pangkalusugan ang ibinibigay ng website na ito at hindi ito kapalit ng konsultasyon sa doktor o health worker. Hindi nagbibigay ng diyagnosis ang symptom checker; pagsusuring medikal lang ang makapagsasabi kung may TB. Sa emergency, tumawag sa 911.',
    file,
  ),
  // Q9: a build without Check (TBPH_CHECK=false) ships this instead, without the check.
  disclaimerTextNoCheck: {
    en: 'This website provides general health information and does not replace a consultation with a doctor or health worker. In an emergency, call 911.',
    fil: 'Pangkalahatang impormasyong pangkalusugan ang ibinibigay ng website na ito at hindi ito kapalit ng konsultasyon sa doktor o health worker. Sa emergency, tumawag sa 911.',
    origin: 'decision',
    src: ['decision:Q9', 'decision:Q9'],
    note: 'The owner\'s approved wording (Q9, 8 Nov 2026): drafted by the lead, approved by the owner.',
  },

  privacy: ui('Privacy', 'Privacy', file),
  privacy1: ui(
    "There are no accounts, and we don't collect personal information. The symptom checker runs entirely in your browser. Your answers are never saved or sent anywhere.",
    'Walang account, at hindi kami kumukuha ng personal na impormasyon. Tumatakbo lamang sa iyong browser ang symptom checker. Hindi kailanman sine-save o ipinapadala kahit saan ang iyong mga sagot.',
    file,
  ),
  // Q9: a build without Check (TBPH_CHECK=false) ships this instead, without the check.
  privacy1NoCheck: {
    en: 'There are no accounts, and we don\'t collect personal information.',
    fil: 'Walang account, at hindi kami kumukuha ng personal na impormasyon.',
    origin: 'decision',
    src: ['decision:Q9', 'decision:Q9'],
    note: 'The owner\'s approved wording (Q9, 8 Nov 2026): drafted by the lead, approved by the owner.',
  },
  privacy2: ui(
    'We use your location only to sort places by distance. It stays on your device.',
    'Ginagamit lang namin ang lokasyon mo para ayusin ang mga lugar ayon sa layo. Nananatili ito sa iyong device.',
    file,
  ),
  privacy3: ui(
    'The app saves its pages and data on your phone so it works offline. There is no tracking and no analytics.',
    'Sine-save ng app ang mga pahina at datos nito sa phone mo para gumana ito kahit offline. Walang tracking at walang analytics.',
    file,
  ),
  privacyServices: {
    en: 'TB PH serves its own fonts, so no font service sees your visit. Our web host, Cloudflare, sees your IP address, your browser and the pages you open. The map comes from OpenStreetMap, and only if you open it; OpenStreetMap then sees your IP address and the area on the map, which is around you if you used your location. Directions open in Google Maps, which then sees the place you chose. For Sakay.ph, we copy the address and open sakay.ph, which sees it only if you paste it there. Calls go through your phone.',
    fil: 'Ang TB PH mismo ang nagbibigay ng mga font nito, kaya walang font service na nakakakita sa pagbisita mo. Nakikita ng aming web host, ang Cloudflare, ang IP address mo, ang browser mo at ang mga pahinang binubuksan mo. Galing sa OpenStreetMap ang mapa, at kapag binuksan mo lang ito; makikita ng OpenStreetMap ang IP address mo at ang lugar na nasa mapa, na nasa paligid mo kung ginamit mo ang lokasyon mo. Sa Google Maps bumubukas ang direksiyon, kaya makikita nito ang lugar na pinili mo. Para sa Sakay.ph, kinokopya namin ang address at binubuksan ang sakay.ph; makikita lang nito ang address kung i-paste mo ito roon. Dumadaan sa phone mo ang mga tawag.',
    origin: 'decision',
    src: ['decision:Q5', 'decision:Q5'],
    note: 'The owner\'s approved wording (Q5, 8 Nov 2026): drafted by the lead, approved by the owner.',
  },

  updates: ui('Data and updates', 'Datos at mga update', file),
  updatesText: {
    en: "Data last updated {date}. WHO published the Global Tuberculosis Report 2026 on 12 November 2026. This site still shows the 2025 report, which covers 2024. PhilHealth updates its TB-DOTS list regularly. Ours is from PhilHealth's list of {listDate}.",
    fil: 'Huling update ng datos: {date}. Inilabas ng WHO ang Global Tuberculosis Report 2026 noong 12 Nobyembre 2026. Ang nasa site na ito ay mula pa sa 2025 report, na sumasaklaw sa 2024. Regular na ina-update ng PhilHealth ang TB-DOTS list nito. Ang sa amin ay mula sa listahan ng PhilHealth noong {listDate}.',
    origin: 'ui',
    src: ['decision:V41', 'decision:V41'],
    flags: ['FIL-REVIEW'],
    note: 'V41 (7 Dec 2026): the prototype\'s first sentence (the data date, docs/copy-overrides.md), then the design chat\'s lines for WHO\'s 2026 report and the list\'s date, in place of "expected in late 2026" and "we refresh ours every month". {date} is the newest data-file date (src/lib/dates.ts), {listDate} the list\'s (src/lib/list-date.ts).',
  },
  // V41: the sources, under "Data and updates" here and in the Data page's methods list.
  srcWho: {
    en: "TB figures: WHO, Global Tuberculosis Programme data, {year}, accessed {date}. The Philippines reported the country's data to WHO. WHO does not endorse this site.",
    fil: 'Mga bilang sa TB: WHO, Global Tuberculosis Programme data, {year}, kinuha noong {date}. Ang Pilipinas ang nag-ulat ng datos ng bansa sa WHO. Hindi ineendorso ng WHO ang site na ito.',
    origin: 'ui',
    src: ['decision:V41', 'decision:V41'],
    flags: ['FIL-REVIEW'],
    note: "V41 (7 Dec 2026): the design chat's line for WHO's data terms, which the owner confirmed. {year} is the WHO report's year and {date} the day the figures were taken, both from the data pack (src/lib/dates.ts).",
  },
  srcClinics: {
    en: 'Clinic list: PhilHealth, List of Accredited TB DOTS Clinics, as of {listDate}. This site is not run by PhilHealth.',
    fil: 'Listahan ng klinika: PhilHealth, List of Accredited TB DOTS Clinics, hanggang {listDate}. Hindi PhilHealth ang nagpapatakbo ng site na ito.',
    origin: 'ui',
    src: ['decision:V41', 'decision:V41'],
    flags: ['FIL-REVIEW'],
    note: "V41 (7 Dec 2026): the design chat's line for PhilHealth's list, which the owner confirmed. {listDate} is the list's date (src/lib/list-date.ts).",
  },
  version: {
    en: 'Version {v}',
    fil: 'Bersyon {v}',
    origin: 'ui',
    src: ['decision:V41', 'decision:V41'],
    flags: ['FIL-REVIEW'],
    note: 'V41 (7 Dec 2026): the release number (src/lib/version.ts), so a tester can say which build they saw.',
  },

  appH: ui('Use TB PH like an app', 'Gamitin ang TB PH na parang app', file),
  appText: ui(
    'Add TB PH to your home screen. It opens full screen, and once it has been opened, the planner, the symptom check and Learn still work without a signal.',
    'Idagdag ang TB PH sa home screen mo. Bumubukas ito nang full screen, at kapag nabuksan na minsan, gumagana pa rin ang planner, ang symptom check at ang Alamin kahit walang signal.',
    file,
  ),
  // Q9: a build without Check (TBPH_CHECK=false) ships this instead, without the check.
  appTextNoCheck: {
    en: 'Add TB PH to your home screen. It opens full screen, and once it has been opened, the planner and Learn still work without a signal.',
    fil: 'Idagdag ang TB PH sa home screen mo. Bumubukas ito nang full screen, at kapag nabuksan na minsan, gumagana pa rin ang planner at ang Alamin kahit walang signal.',
    origin: 'decision',
    src: ['decision:Q9', 'decision:Q9'],
    note: 'The owner\'s approved wording (Q9, 8 Nov 2026): drafted by the lead, approved by the owner.',
  },
  appLink: ui('How to install', 'Paano i-install', file),

  // V11: "Aksesibilidad" in Filipino, as in the v8 prototype and the footer link; FIL-REVIEW, as every ui() string.
  a11y: ui('Accessibility', 'Aksesibilidad', file),
  a11yText: {
    en: "We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA. The site works with a keyboard and screen readers, uses large text and strong contrast, and every chart has a table version. Known limitation: the optional map works best with a mouse or touch, so the same places are always listed as text.",
    fil: 'Layunin naming maabot ang Web Content Accessibility Guidelines (WCAG) 2.2, level AA. Gumagana ang site gamit ang keyboard at screen reader, malalaki ang titik at malinaw ang kulay, at may talaan ang bawat chart. Limitasyon: pinakamainam gamitin ang mapa gamit ang mouse o touch, kaya laging nakalista rin bilang teksto ang parehong mga lugar.',
    origin: 'decision',
    src: ['decision:A3', 'decision:A3'],
    flags: ['FIL-REVIEW'],
    note: 'The prototype\'s text without its last sentence, "If something doesn\'t work for you, tell us at [email]." (FIL to match): the site launches without a contact email (A3, 9 Nov 2026).',
  },

  numbers: ui('Helpful numbers', 'Mga numerong makatutulong', file),
  call: ui('Call {who}, {number}', 'Tumawag sa {who}, {number}', file),
  fromList: ui('From the PhilHealth TB-DOTS list', 'Mula sa listahan ng PhilHealth ng TB-DOTS', file),
  n911_who: ui('Emergency (police, fire, medical)', 'Emergency (pulis, bumbero, medikal)', file),
  n911_note: ui('National emergency hotline', 'Pambansang emergency hotline', file),
  n1555_who: ui('DOH hotline', 'Hotline ng DOH', file),
  n1555_note: {
    en: 'Press 2 for the National Patient Navigation and Referral Center.',
    fil: 'Pindutin ang 2 para sa National Patient Navigation and Referral Center.',
    origin: 'decision',
    src: ['decision:V4', 'decision:V4'],
    note: "V4: the owner verified 1555 and gave this wording (v7), replacing the prototype's \"[VERIFY] Confirm before launch\".",
  },
  lcp_who: ui('Lung Center of the Philippines, TB DOTS', 'Lung Center of the Philippines, TB DOTS', file),
  lcp_number: ui('8924-6101 loc. 1856–1857', '8924-6101 loc. 1856–1857', file),
  pts_who: ui('Philippine Tuberculosis Society, Quezon Institute', 'Philippine Tuberculosis Society, Quezon Institute', file),
  pts_number: ui('8356-5857 loc. 125', '8356-5857 loc. 125', file),
  local_who: ui('Your local health center', 'Ang inyong lokal na health center', file),
  local_note: ui('Usually the fastest first stop', 'Kadalasang pinakamabilis na unang puntahan', file),

} satisfies Dict;
