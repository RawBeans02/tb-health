// Header, phone tab bar, footer and skip link (README:125–145, pack §1).
import { pack, ui, type Dict } from './types.ts';

export const chrome = {
  skip: ui('Skip to content', 'Lumaktaw sa nilalaman', 'SiteHeader.dc.html'),
  navMain: ui('Main', 'Pangunahing nabigasyon', 'SiteHeader.dc.html'),
  navMore: ui('More pages', 'Iba pang pahina', 'SiteFooter.dc.html'),
  langGroup: pack('Language / Wika', 'Language / Wika', 25),
  langEn: pack('English', 'English', 25),
  langFil: pack('Filipino', 'Filipino', 25),

  nav_home: {
    en: 'Find TB care',
    fil: 'Hanapin ang gamutan',
    origin: 'override',
    src: ['readme:132', 'readme:132'],
    flags: ['FIL-REVIEW'],
    note: 'Pack :17 and :20 name the pages "Home" / "Simula" and "Find a TB-DOTS center" / "Hanapin ang TB-DOTS center" at /find; README uses "Find TB care" for both, at / and /places.',
  },
  nav_check: pack('Check symptoms', 'Suriin ang sintomas', 19),
  nav_learn: pack('Learn about TB', 'Alamin ang TB', 18),
  nav_data: pack('The data', 'Ang datos', 21),
  nav_about: pack('About', 'Tungkol sa amin', 22),
  // V11: the v8 pack's footer link, "Aksesibilidad" in Filipino, flagged for the native-speaker review.
  nav_a11y: pack('Accessibility', 'Aksesibilidad', 23, 23, ['FIL-REVIEW']),
  nav_install: ui('Install the app', 'I-install ang app', 'SiteFooter.dc.html'),

  // The phone tab bar's short labels (design v3, step 17): one line each, so five fit a 320px
  // phone at 14px. The header and footer keep the full labels above. My care's ("My care" /
  // "Aking gamutan") isn't here: its tab isn't live (V28), and this dictionary ships in the
  // in-place language JSON.
  tab_home: { ...ui('Find care', 'Hanapin', 'HANDOFF.md'), note: 'HANDOFF.md:233 ("18 Nov 2026"), as SiteHeader.dc.html:70 (TABS).' },
  tab_check: { ...ui('Check', 'Suriin', 'HANDOFF.md'), note: 'HANDOFF.md:233 ("18 Nov 2026"), as SiteHeader.dc.html:70 (TABS).' },
  tab_learn: { ...ui('Learn', 'Alamin', 'HANDOFF.md'), note: 'HANDOFF.md:233 ("18 Nov 2026"), as SiteHeader.dc.html:70 (TABS).' },
  tab_data: { ...ui('Data', 'Datos', 'HANDOFF.md'), note: 'HANDOFF.md:233 ("18 Nov 2026"), as SiteHeader.dc.html:70 (TABS).' },

  safety: pack(
    "This site gives general information. It is not a diagnosis. If you've had a cough for 2 weeks or more, get tested. It's free at public health centers.",
    'Pangkalahatang impormasyon lamang ang nasa site na ito; hindi ito diyagnosis. Kung dalawang linggo ka nang inuubo o higit pa, magpasuri. Libre ito sa mga pampublikong health center.',
    28,
    29,
  ),
  emergencyLead: pack('Emergency?', 'Emergency?', 32, 33),
  emergencyCall: pack('Call 911.', 'Tumawag sa 911.', 32, 33),
  credit: {
    en: 'Data: WHO Global Tuberculosis Report 2025, DOH, PhilHealth. Last updated {date}.',
    fil: 'Datos: WHO Global Tuberculosis Report 2025, DOH, PhilHealth. Huling update: {date}.',
    origin: 'override',
    src: ['readme:146', 'proto:SiteFooter.dc.html'],
    flags: ['FIL-REVIEW'],
    note: 'Pack :36–37 say 23 October 2026; README and the prototype say 30 October 2026. {date} is the newest data-file date (src/lib/dates.ts).',
  },
  creditOsm: {
    en: 'Clinic positions:',
    fil: 'Mga lokasyon ng klinika:',
    origin: 'decision',
    src: ['decision:Q8', 'decision:Q8'],
    note: "The owner's approved wording (Q8, 8 Nov 2026): the clinic positions are OpenStreetMap data (Nominatim), which asks for this credit. SiteFooter.astro follows it with the link \"© OpenStreetMap contributors\".",
  },
  // V40: the town boundaries' credit, its own line under the OpenStreetMap one.
  creditMap: {
    en: 'Map: boundaries from NAMRIA and PSA (OCHA COD-AB)',
    fil: 'Mapa: mga hangganan mula sa NAMRIA at PSA (OCHA COD-AB)',
    origin: 'ui',
    src: ['decision:V40', 'decision:V40'],
    flags: ['FIL-REVIEW'],
    note: "V40 (7 Dec 2026): the owner kept this credit over the design chat's. Every clinic's town, and 216 of the town points, come from the PSGC boundaries (NAMRIA and PSA, through OCHA COD-AB), whose licence (CC BY-IGO) asks for credit. The Filipino is the lead's.",
  },
} satisfies Dict;
