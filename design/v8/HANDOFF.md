# TB PH — handoff notes (v6: every page on v4, phone app, more data)

Static, frontend-only. One file per page; shared chrome is two child components. v1 (story-first home) is archived in `v1/`.

## Files
| Route | File |
|---|---|
| `/` | `Home.dc.html` — route planner and results (Tweaks: `demo` = live / empty / located / far) |
| `/place/{id}` | `Place.dc.html?id=…` — shareable place page; `stop`, `need`, `near`, `loc=gps` are optional context |
| `/places` | `Places.dc.html` — full list, filters, sort by distance, optional map (Leaflet + OSM, loaded only when opened) |
| `/check` | `Check.dc.html` — screening flow; results A, B and C link to `Home.dc.html?need=all` |
| `/learn` | `Learn.dc.html` |
| `/data` | `Data.dc.html` — dot story on top (`DotStory.dc.html`), then 15 charts |
| `/about` | `About.dc.html` — includes location note and accessibility statement |
| 404 | `404.dc.html` |
| shared | `SiteHeader.dc.html` (desktop nav, mobile bottom nav, language toggle), `SiteFooter.dc.html`, `tbph-core.js` |
| spec | `Design System.dc.html` — v3 palette (TB red + teal), glass bars, route line, stops, chips, button hierarchy |
| SEO | `robots.txt`, `sitemap.xml` (placeholder domain `tbph.example.org`) |

## Planner logic (`tbph-core.js`)
- Facilities: tries `data/tb-dots-facilities.json`, falls back to the SAMPLE (a 404 for the full file is expected until it exists).
- Typed places match a gazetteer built from facility city coordinates (cities plus province averages). No geocoding calls from the browser.
- Distance: haversine. Shown as "about n km" unless both the facility (`geo_precision` address/confirmed) and the user (GPS) are precise.
- Services: X-ray counts only when `svc_chest_xray = yes`; test counts `yes` or `onsite_or_referral`; medicines `yes`. Unknown shows "Call to confirm".
- Per stop: 3 nearest offering the service. None within 10 km shows the "Nothing within 10 km" copy and the nearest in the province (from the typed place, or the nearest facility for GPS). No confirmed X-ray within 10 km shows the referral copy and the nearest TB-DOTS centers with their X-ray status.
- Directions use coordinates only when they are precise; with sample (approximate) coordinates they use name + address, so nobody is routed to a city centre.
- Privacy: GPS never enters the URL or storage. URLs carry `need`, `near` (typed text) or `loc=gps` (a flag; the next page asks the browser again).
- Sakay.ph: copies name + address, then opens sakay.ph. [VERIFY] direct destination links.

## New strings not in the content pack (need EN/FIL review)
Planner/place: My location / Ang aking lokasyon; See more places / Tingnan ang iba pang lugar; Back to your route / Bumalik sa iyong daan; You're at stop n of 3 / Hintuan n sa 3; What to bring heading (FIL: Ano ang dadalhin); Copied. Paste it into Sakay.ph. / Nakopya na. I-paste ito sa Sakay.ph.; Services / Mga serbisyo; Hours / Oras; Phone / Telepono; This place isn't on the list.; the sample-pin note.
Places: Service / Serbisyo; List / Listahan; Map / Mapa; map loading/error lines; "Find TB care near you" used as page title.
About: Accessibility statement (EN + FIL) [REVIEW]; footer link "Accessibility".
404 page copy. Earlier v1 strings (step counter, buttons, chart labels) still apply.

## SOT audit (Ultimate Build Source of Truth), summary
- Decision friction: one solid teal primary action per screen; the repeated row action is outlined teal and "Call before you go" is a text link; Walk/Drive and Sakay live on the place page. ✅
- Familiar patterns: 4-tab bottom nav, Home far left. ✅
- Generic-look check (v3): palette back to the brief plus World TB Day red; removed the sun/butter/mint/deep-teal panels, the check-icon row, pills and the dark hero. Glass only on the header and tab bar, with an opaque fallback (no backdrop-filter, Reduce Transparency, Increase Contrast). ✅
- Empty states: no location, permission denied, no match, nothing within 10 km, no confirmed X-ray, list empty (with Clear filters). ✅
- Loading/error states for facility and map loads, with retry. ✅
- Skip link, focus moved to results, labelled inputs, keyboard radios, visible focus (3px ink ring). ✅ Runtime screen-reader pass 🔍
- Permission timing: location is requested only on "Use my location", after the note explains why. ✅
- Real 404 ✅; print stylesheet (screening summary) ✅; copy feedback ✅; last-updated date in footer ✅.
- SEO: titles/descriptions per page ✅; one H1 per page ✅; robots/sitemap 🟡 (placeholder domain); canonical + og:image ❌ (need production URLs and an image).
- Accessibility statement ✅ (needs contact email).
- Performance: facility file and map load lazily; fonts have fallbacks. Lighthouse on the deployed build 🔍. Consider self-hosting fonts (privacy + speed).
- Privacy text: mention Google Fonts, map tiles and Google Maps links if kept 🟡.
- Cookie banner ⭕ (only a language preference is stored); analytics ⭕; payments/accounts ⭕.

## Open items
Clinical review of `/check` and Learn L6; DOH hotline [VERIFY]; YAKAP X-ray list; DOH-NTP lab list; geocoding (`geocode_facilities.py`); partner logos; group name and email; full facility list; production domain for sitemap/canonical.

## Standalone export
Pages fetch JSON and load `tbph-core.js` at runtime. For a single offline file, inline the JSON and the script.

## v5 (30 Oct 2026): phone app, more data, sourced claims
Home is approved; its visuals are unchanged (only app tags were added to its `<head>`).

**Phone app (PWA)**
- New files: `manifest.webmanifest`, `sw.js`, `pwa.js`, `icons/` (app icon, maskable, apple-touch-icon, favicons, 4 shortcut icons, `og-image.png`), `index.html` (redirects to Home), `Install.dc.html` (v4, EN/FIL).
- App tags (manifest, theme color, iOS home-screen tags, icons, `pwa.js`) added to the `<head>` of Home, Places, Place, Check, Learn, Data, About, 404 and Install. Footer: new link "Install the app" / "I-install ang app".
- `pwa.js`: registers the service worker; holds back Chrome's automatic banner; exposes `window.TBPH_PWA` (`canInstall()`, `promptInstall()`, `isStandalone()`, `platform()`); sets `html[data-standalone|data-platform|data-online|data-installable]`; fires `tbph:installable`, `tbph:installed`, `tbph:online`, `tbph:offline`.
- `sw.js`: precaches all pages, child components, runtime, data and icons, plus the three pinned CDN files `support.js` loads (React 18.3.1, ReactDOM 18.3.1, Babel 7.29.0). Pages: network-first (4 s), then cache, then a bilingual offline page. Data and assets: stale-while-revalidate. Map tiles, Google Maps and sakay.ph: never cached. **Bump `VERSION` on every release**; update `CDN_PRECACHE` if `support.js` changes versions.
- Manifest shortcuts (long-press the icon): Find TB care, Check symptoms, Learn about TB, The data. `start_url` and shortcut URLs use `.dc.html` paths; rewrite them to production routes when porting.
- Tested in headless Chromium: manifest has no errors; the only installability error was the test browser's incognito mode; after one online visit Home, Check, Learn, Data, Places, About and Install all open offline; no page scrolls sideways at 320 px or 390 px. Not yet tested: real iPhone/Android installs, and CDN caching on a real host (the sandbox can't reach unpkg; verified with identical local copies).
- Weight: the prototype runtime downloads Babel standalone (~3.1 MB) on a first visit; repeat visits come from the cache. A production build (Claude Code handoff) removes in-browser Babel.

**More data and claims**
- `data/tb-ph-data.json` new sections: `diagnostics_network` (testing sites, rapid-test sites and volumes 2019–2024), `financing` (budget, expected and received funding by source 2019–2025, with `caveat_2025`), `bcg_coverage` (2010–2024), `sdg_context` (slums, smoking by sex, undernutrition, diabetes, alcohol, HIV, UHC index, health spending, social protection, clean fuels, poverty).
- `data/claims.json`: 44 claims in EN and FIL across 11 topics, each with source ids (`sources` map with URLs), `kind`, `data_key` and suggested pages. Numbers are generated from the data file.
- Rebuild order: `pipeline/build_tb_ph_data.py` → `pipeline/build_tb_ph_data_extras.py` → `pipeline/build_claims.py`.

**Known issue for the next round:** About › Helpful numbers renders `{{ n.who }}` and `{{ n.note }}` empty. The v3 prompt (`reference/claude-design-prompt-v3.md`) covers this, the v4 migration of the other pages, and where the new data and claims go.

## v6 (30 Oct 2026): every page on v4, sourced claims on Learn and Data
Home and SiteHeader are unchanged. Every other page now uses the approved v4 look (Canvas `#F1F3F4`, white groups, capsules, segmented controls, Atkinson only; Newsreader only in the wordmark). Specs: `design_handoff_tb_ph/README.md`; evidence: `design_handoff_tb_ph/reference/AUDIT-v6.md`.

**Pages**
- SiteFooter: v4, same language toggle as the header, "Install the app" hidden when installed, "Last updated 30 October 2026".
- Places: Home's location field, Service segmented control, Filters sheet on phones (grabber, Done, swipe/Escape/scrim to close, focus trap) and a left panel at 1080 px and wider, one grouped list of Home's facility rows, List/Map segmented, sort switch, offline line.
- Place: one solid "Commute directions"; Walk, Drive, Sakay copy as soft capsules; Services and Details groups (adds "Accreditation until"); stop indicator drawn as a short route line; offline line; install row when not installed.
- Check: grouped option rows like Home's "I need"; segmented route-line progress + "Step n of N"; Back top left; Next pinned above the tab bar; urgent screen on Film with a white "Call 911" capsule; patient card kept; install row on results A–C. [REVIEW] flags kept.
- Learn: Atkinson 18 px; collapsible contents on phones, sticky sidebar with scroll-spy at 1080 px; "By the numbers" (claims with sources, links to `Data.dc.html#claim-{id}`) and "Back to top" in every section; myths table on wide screens, rows on phones.
- Data: dot story kept (text in v4 type); every chart on a white panel with takeaway, caption, source and a soft "View as table"; stats as rows (no tiles); jump list; "Back to top"; new d16–d20; "TB in numbers" (44 claims by topic, anchors `#claim-{id}`).
- About: grouped sections; partners row; Helpful numbers fixed (who, number, note on every row); "Use TB PH like an app"; Privacy covers offline storage, no tracking and the three outside services.
- 404: v4 with a solid and a soft capsule.

**Bugs fixed**
- About › Helpful numbers, Data › "View as table" and Learn › myths used `<table>` with repeat blocks inside `<tbody>`/`<tr>`; the HTML parser moves those blocks out of the table, so cells rendered empty. All three are ARIA tables built from rows now. Avoid that pattern in the prototype format.
- Data at 320 px scrolled sideways (16–19 px) because of two chart labels; legends now wrap and target labels stay inside the chart.

**Phone app**
- Kept every file and `<head>` tag. Pages read `html[data-standalone]` and `html[data-online]` (set by `pwa.js`) through a MutationObserver; no separate detection. Install entry points: footer link, About section, Place row, Check results A–C. No launch modal or banner. `sw.js` VERSION is now `tbph-2026-10-30c`.

**Shared logic**
- `tbph-core.js › prep()` returns `accr` (accreditation expiry). Chip colours are unchanged in the core so Home stays identical; other pages render the "Offers this" chip text in white.

**QA (Chromium preview, `prototype/qa-harness.html`)**
- 45 loads (9 pages × 320/390/768/1280 px EN + 320 px FIL): 0 px sideways scroll, 0 unresolved template text, one H1 per page, no visible control under 44 px, no text under 14 px in main. Check and the Filters sheet move focus correctly. Data renders d16–d20, 44 claim anchors and full tables.
- Not yet: VoiceOver/TalkBack and keyboard passes by hand, real-device installs, Lighthouse on a production build.

**Open items**: type scale consolidation; dark mode; clinical review (Check, Learn L6); consider Ink question titles on Check; d1–d15 takeaways from `claims.json` in production; em dashes in existing content-pack copy; production domain (canonical, og:image, sitemap); placeholders (group name, email, partners, reviewer); DOH hotline [VERIFY].

## v8 (10 Nov 2026): fix pass after comparing with the live site
- Learn L5: "PhilHealth's YAKAP package (formerly Konsulta) covers chest X-rays for members registered at a YAKAP clinic." (FIL: "Sakop ng YAKAP package ng PhilHealth (dating Konsulta) ang chest X-ray para sa mga miyembrong rehistrado sa isang YAKAP clinic."). Matches the planner's stop text. FIL flagged for native review.
- Filipino label for Accessibility: "Aksesibilidad" (footer link and About heading). FIL flagged for native review.
- Claims: three claims use the content pack's rounding (14% and 12%; about 27,900; about 7,500). `pipeline/build_claims.py` updated.
- Phone feel (mobile-native): page shells use `100dvh`; the dot story's sticky stage uses `100svh` so the canvas doesn't resize when the URL bar moves; `theme.css` removes the tap flash, adds `touch-action: manipulation`, a pressed state (opacity 0.82), `user-select: none` on controls, no overscroll in the installed app, and `overflow-wrap: break-word` for long names (break-ui). Hover styles are applied by the canvas runtime, so gating them behind `(hover: hover) and (pointer: fine)` is done in the production build.
- Content pack (`reference/content-and-data-pack.md`) is now the v8 copy baseline: no em dashes (copy uses the v7 wording; empty table cells use an en dash; headings use colons), the YAKAP wording, the Aksesibilidad label, and source S24.
- Checked, no change needed: every "›" chevron is already `aria-hidden`.
- Not adopted: glisse (Liquid Glass components). React-only, pre-1.0, heavy SVG refraction for low-end Android, and no reduced-transparency or high-contrast fallback.
- `sw.js` VERSION `tbph-2026-11-04b`.

## v9 (10 Nov 2026): visuals on Learn
- Seven figures, each restating only its section's text or data:
  - L1: carrying germs is not being sick (1 in 4 people carry TB germs; of every 20 carriers, 1 or 2 get sick)
  - L2: how TB spreads (a shared room, cough droplets in the air) and how it doesn't (handshakes, shared plates and utensils, sweat)
  - L3: the 2-week rule (14-day track ending in "get tested")
  - L4: TB cases linked to each risk factor (bars from `risk_factor_attributable_cases_2024`)
  - L6: feeling better isn't the finish line (6-month timeline; 4 months for children with non-severe TB). Part of the L6 [REVIEW]
  - L7: drug-resistant TB treatment, 2 years before and 6 months now
  - L9: catastrophic costs (two 100-square grids from `patient_costs`: 42 and 90 in 100 households)
- Built with HTML and CSS (inline SVG only for icons), so text stays at real sizes on a 320px phone, dark mode works through the `--tb-*` tokens, and the build can render them with no JavaScript.
- Accessibility: each is a `<figure>` named by its visible `<figcaption>`; the drawing has `role="img"` with a full-sentence label; decorative parts are `aria-hidden`; no information is carried by colour alone (every colour has a text key or label).
- Copy: the EN/FIL strings are in the content pack under "Learn visuals (v9)". FIL flagged FIL-REVIEW.

## Design v2 (16 Nov 2026): themes, less text, smoother motion, lab data slot
Stakeholder feedback after the 9/10 review: keep the UX and the glass, rethink the colour theme using international medical design (US, Japan, Korea), cut wordiness, smooth the motion, and prepare for TB lab data from the Data2Care API.

**Themes** (`theme.css`, review page `Themes v2.dc.html`)
- Four themes, each with light and dark values that pass WCAG AA (23 automated contrast checks per theme): `kr` (default), `us`, `jp`, `v1`.
  - `kr`, Korea: one bright blue (#206BF4) on a light grey canvas with near-black ink. Reference: KRDS, whose government blue is #256EF4; ours is one step deeper so white text reaches 4.6:1.
  - `us`, United States: deep blue #005EA2 with navy ink and pale blue tints. Reference: USWDS and the federal healthcare design system.
  - `jp`, Japan: near-white canvas, sumi-black ink, one indigo (#2A4FBF). Reference: the Digital Agency design system.
  - `v1`: the first design (teal actions, TB red titles), kept for comparison.
- What every new theme changes: page titles use `--tb-title` (ink, not red); the "you are here" dot uses `--tb-here` (the action colour, as on maps); the wordmark uses `--tb-brand`; red (`--tb-red`) is only for urgent screens, errors and illness data. This supersedes decision Q10 (red question titles) if a new theme is chosen.
- Switching: `<html data-theme="kr|us|jp|v1">`. The review page saves the choice in `localStorage` (`tbph-theme`) and SiteHeader applies it on every page. This switch is for design review only and is removed once a theme is chosen. `data-theme-scope` previews a theme inside one block.
- The dot story canvas and the map markers read the theme's tokens. SVG colours written as attributes are mapped in `theme.css` for every theme.
- Not yet themed: the app icon, share image, manifest colours and `theme-color` metas still use v1 colours until a theme is chosen.

**Less text**
- Planner stop explanations are one or two short sentences. Location note, "I need" labels, Places intro, Check intro and Install intro are shorter.
- Learn: text that the figures now show is removed (see the content pack, "v2 copy trim"). Nothing clinical was reworded; the L6 treatment text is unchanged.

**Motion**
- State changes ease over 180 ms (`--tb-ease`), presses scale to 0.97, in-page jumps scroll smoothly, and pages cross-fade with cross-document view transitions where the browser supports them. All of it is off under reduced motion, and only colour, opacity and transform animate.

**TB lab data (Data2Care)**
- `tbph-core.js` now loads an optional `data/tb-labs.json` and merges it by facility id. A lab confirmed on site turns that place's TB test label into "Offers this", so the route's test stop prefers real labs.
- Shape: `{ "source": "...", "updated": "YYYY-MM-DD", "labs": [{ "facility_id": "PH-DOTS-00817", "on_site": true, "tests": ["xpert"], "turnaround_days": 2 }] }`.
- The site is static, so the API is not called from the browser with a secret key. Either sync the API into `data/tb-labs.json` in the data pipeline, or call it through a small server function on the host. Needed from the API owner: endpoint, authentication, fields, how labs map to PhilHealth facility ids, update frequency and the credit line to show.

**Theme switch on every page (16 Nov 2026, later the same day)**
- The header now has a round "Colour theme" button (a half-filled circle in the current action colour) next to the language toggle. It opens the phone's own picker with the four themes: Blue (Korea), Deep blue (US), Indigo (Japan), Teal (v1). The choice is saved on the device (`tbph-theme`) and the dot story repaints when it changes.
- Rendered and checked at 390 px and 320 px, in English and Filipino, light and dark: Home in all four themes, a planned route, Places, Place, Check, Data, every Learn figure and the Themes v2 page. No page scrolls sideways.
- Learn L2 figure: the "Not through" items are rows instead of three narrow tiles, because "Pakikipagkamay" broke mid-word.

**Two more themes, after the stakeholders' reference images (17 Nov 2026)**
- References: a slate-blue healthcare landing page with glass panels and a lime call to action; a bright grey and electric-blue diagnostics page; a sky-blue hospital site with navy headings and white cards.
- `sky` (new default): light mode is a sky-blue atmosphere (`--tb-canvas-bg` gradient with a soft light bloom) with navy text, white cards and a blue action colour (#1F6FE0). Dark mode is slate blue with a lime action colour.
- `slate`: slate blue with lime (#C7EC5C) at all times. It is one shade deeper than the reference, because coloured text such as the red "Call 911" link can't reach 4.5:1 on a mid-tone panel.
- New tokens: `--tb-on-accent` (text on the action colour: white, or navy on lime), `--tb-canvas-bg` (page atmosphere) and `--tb-map-bg` (Home backdrop). Every theme sets them. 25 automated contrast checks pass for the two palettes.
- The header switch and the Themes v2 page list six themes: Sky, Slate and lime, Blue (Korea), Deep blue (US), Indigo (Japan), Teal (v1).

## My care preview (17 Nov 2026): accounts, a patient's record, and a health worker's view
Requested by the consulting doctor. This is a design preview with sample data kept in the browser. Nothing is sent anywhere. The real build is planned in `design_handoff_tb_ph/reference/my-care-build-plan.md`.
- `Account.dc.html`: sign up or log in. Choice of patient or health worker (health workers need an invitation code), mobile number, 6-digit PIN, and a consent tick for keeping health records.
- `MyCare.dc.html`: stage on a five-step strip with treatment day and progress; today's medicines with "Mark as taken" and Undo; the last 7 days as dots (a ring is a missed day); next visit; records in three tabs (Visits, Results, Medicines) with add forms; who can see the record, with a code field and "Stop sharing"; the emergency line.
- `Doctor.dc.html`: patients who shared their record, with whoever needs a check-in first (two missed days in the last seven); a patient's stage, last 14 days, medicines, results and consultations; add a note; update the stage.
- `tbph-care.js`: the sample data and the rules to port (doses for a date, the last-n-days record, treatment progress, check-in status, sharing).
- Navigation: "My care" is in the header and footer, and takes the fourth phone tab. "The data" stays in the header and footer. The header shows the full nav from 1140 px in English and 1320 px in Filipino. (Changed 18 Nov: five tabs with "The data", and 1240 px in Filipino. See the last section.)
- Styles: these three pages use a short set of classes in their own `<style>` instead of inline styles, all on the `--tb-*` tokens, with hover limited to mouse devices.
- Rendered and checked at 390 px and 320 px, in English and Filipino, in Sky and Slate: sign-up into My care, marking a dose, an open form, the health worker's list and detail, and the desktop header.
- Before any real build: the owner decisions and privacy duties in the build plan. The site's "no accounts" privacy text must change when this ships.
- Hosting path (owner, 17 Nov 2026): the alpha runs on the owner's personal GitHub and Cloudflare accounts with synthetic data only, then moves to the official Amazing Labs accounts after approvals and testing. The build plan's section 9 has the rules and the handover checklist.

## Design v3 (17 Nov 2026): the new design, rebuilt on the live site's colours
Owner instruction, 17 Nov: follow the current tb-ph.pages.dev colours for now while design v3 is rebuilt. Brief: `design_handoff_tb_ph/reference/claude-design-prompt-v3-2026-11.md`.

**Colour**
- The default theme is the live site's palette (key `v1`): Canvas #F1F3F4, white groups, Ink #14212B, Teal #1E6B70 for actions, TB red #C42032 for titles, the wordmark and "you are here". The light values match `src/styles/tokens.css` in the production repo, and dark uses the live dark values (Canvas #0E1417).
- This sets aside "titles are ink" from Design v2 for the default theme only. The other five themes (Sky, Slate and lime, Korea, US, Japan) are unchanged and still in the header switch.
- The switch saves under a new key, `tbph-theme-v3`, so a choice saved during the v2 review doesn't override the default.
- Not changed: app icon, share image, manifest colours and the `theme-color` metas were already the live colours.

**What v3 adds on top of those colours** (`theme.css`)
- Atmosphere: the page starts at Map ground #DCE6E5 and reaches Canvas by 960px, with a soft white bloom (dark: #13272C to #0E1417). `--tb-chrome` (browser bar) follows the top of the page: #DCE6E5 and #13272C.
- Depth: every white group has a hairline and a soft shadow (`--tb-card-shadow`). Glass is three classes (`.tb-glass`, `.tb-bar`, `.tb-float`) that turn solid in CSS when blur is missing or the person asks for less transparency or more contrast. Home no longer checks this in JavaScript.
- New colour pairs: TB red on #DCE6E5 4.6:1; Muted on #DCE6E5 4.9:1; dark Muted on the dark bloom #1A3037 5.4:1; dark red on #1A3037 4.65:1. The Home headline on the map backdrop is 4.4:1 in light and 3.3:1 in dark: fine at display size only, so no small text sits on the backdrop.

**Home**
- Hero: one large headline (Atkinson 500, up to 88px) and the lede sit on the backdrop; the planner below is a glass panel. The form's content is unchanged.
- Lungs: `icons/lungs-v3.webp` (58 KB, three alpha masks coloured by `--tb-lung-*`), decorative. They are centred on the route line, which enters the airway and comes out between the lobes: ceramic in light, frosted in dark so the line shows through. Small and cropped on phones, large on desktop. The headline and lede never overlap them (measured at 320, 390, 768, 1000, 1280 and 1440px).
- The backdrop has no "you are here" dot now (the lungs take that place). The red dot stays on "Use my location" and at the start of the route results. The three stops moved below the lungs.
- Two glass badges from 1200px: TB testing sites (`diagnostics_network`, latest year) and treatment success (`treatment_outcomes.new_and_relapse_2023.success_pct`, rounded). Both are read from `data/tb-ph-data.json`; phones don't fetch it.
- Motion: stop discs fill with opacity and transform only.

**Learn and Data**: Learn's title uses the display style. The dot story's opening line is medium weight, up to 68px.

**My care** (classes are in `theme.css` now; the three pages have no styles of their own)
- All three show the banner "Test version: don't enter real health information."
- `Account`: five short steps (who you are, mobile number, code, PIN, consent) with the route-line progress, Back, and Next pinned above the tab bar. Log in is one screen. Each step moves focus to its title.
- `MyCare`: today's medicines are the hero (large time, a mark that fills, "Mark as taken" swaps to "Taken at" and Undo). Then a daily reminder switch with a time, the stage strip, a month view (taken, missed, today), the next visit with a date block, records with add forms in sheets, and sharing by code or by QR.
- `Doctor`: filter chips with counts (All, Needs a check-in, On track), denser rows, and two panes from 1024px where the first patient opens. Add a note and Update stage are sheets. "Add a patient" shows the health worker's code as text and QR; scanning is a placeholder.
- Sheets (`tbph-sheet.js`): bottom sheet with a grabber on phones, centred card from 720px; Cancel and Save; swipe, Escape or a tap outside closes; focus is kept inside and returns to the opener.
- States: loading (skeleton), failed (message and Try again) and empty are real states and can be reviewed with the Tweaks control "view" on MyCare and Doctor.
- `tbph-care.js` adds `month(id, year, month)`, `reminder(id)`, `setReminder(id, on, time)` and `code(id)`. `tbph-qr.js` draws the code (21 by 21, up to 17 characters; use a maintained library in production).
- `sw.js` VERSION `tbph-2026-11-17b`; the lungs are precached.

**New or changed strings (EN / FIL). All Filipino here is FIL-REVIEW.**
- Banner: Test version: don't enter real health information. / Test version: huwag maglagay ng totoong impormasyon sa kalusugan.
- Header theme names: Live site (teal and red) / Live na site (teal at pula); Sky; Slate and lime / Slate at lime.
- Home badges: TB testing sites (2024) / TB testing site (2024); cured or finished treatment (2023) / gumaling o nakatapos ng gamutan (2023).
- Account: Step {n} of 5 / Hakbang {n} sa 5; Back / Bumalik; Next / Susunod; Who are you? / Sino ka?; Your mobile number / Ang iyong mobile number; Enter the code / Ilagay ang code; Choose a 6-digit PIN / Pumili ng 6-digit na PIN; Before you start / Bago ka magsimula; Name or nickname / Pangalan o palayaw; Record medicines, visits and results. / Itala ang mga gamot, pagbisita at resulta.; Needs an invitation code. / Kailangan ng invitation code.; We'll text you a 6-digit code. / Magte-text kami ng 6-digit na code.; 6-digit code / 6-digit na code; Sent to {number}. / Ipinadala sa {number}.; Send a new code / Magpadala ng bagong code; New code sent. / Naipadala ang bagong code.; Test version: any 6 digits work. / Test version: puwede ang anumang 6 na digit.; Enter the 6-digit code. / Ilagay ang 6-digit na code.; Patient / Pasyente.
- My care: Loading your record / Kinukuha ang iyong record; Your record didn't load. Check your connection and try again. / Hindi nakuha ang iyong record. Tingnan ang inyong koneksiyon at subukang muli.; Add the medicines your doctor prescribed. / Idagdag ang mga gamot na inireseta ng iyong doktor.; Remind me every day / Paalalahanan ako araw-araw; Reminder time / Oras ng paalala; Previous month / Nakaraang buwan; Next month / Susunod na buwan; {n} of {m} days complete, {x} missed. / {n} sa {m} araw ang kumpleto, {x} ang may hindi nainom.; No doses were due this month. / Walang dapat inumin ngayong buwan.; All taken / Nainom lahat; Missed a dose / May hindi nainom; Today / Ngayong araw; Enter a code / Maglagay ng code; Show my QR code / Ipakita ang aking QR code; Enter the code your health worker gave you. / Ilagay ang code na ibinigay ng iyong health worker.; My sharing code / Aking code sa pagbabahagi; Show this to your health worker. They scan it or type the code. / Ipakita ito sa iyong health worker. Iso-scan nila ito o ita-type ang code.; Close / Isara; weekday letters Su Mo Tu We Th Fr Sa / Li Lu Ma Mi Hu Bi Sa.
- My patients: Loading your patients / Kinukuha ang iyong mga pasyente; The list didn't load. Check your connection and try again. / Hindi nakuha ang listahan. Tingnan ang inyong koneksiyon at subukang muli.; All / Lahat; No patients here. / Walang pasyente rito.; Choose a patient to see their record. / Pumili ng pasyente para makita ang kanilang record.; {n} of {m} days / {n} sa {m} araw; Add a patient / Magdagdag ng pasyente; Show my code / Ipakita ang aking code; Scan their code / I-scan ang kanilang code; Patients scan this, or type the code, to share their record with you. / Iso-scan ito ng pasyente, o ita-type ang code, para ibahagi ang kanilang record sa iyo.; Camera preview / Preview ng camera; Or type the patient's code / O i-type ang code ng pasyente; Add / Idagdag; Enter the patient's code. / Ilagay ang code ng pasyente.; Test version: adding by code isn't connected yet. / Test version: hindi pa gumagana ang pagdaragdag gamit ang code.
- Removed: the longer role notes on Account, "No medicines for today. Add the ones your doctor prescribed under Medicines.", the 7-day dots and their key on My care (the month view replaces them), and the list intro on My patients.

**Open questions**
1. Colours: keep the live palette for v3, or return to one of the five alternatives once the layout is approved?
2. Is Home's backdrop without the red "you are here" dot acceptable?
3. Are testing sites and treatment success the right two facts for the badges?
4. The reminder only stores a choice and a time. Sending it needs the installed app and notification permission (build plan).
5. Scanning a patient's QR is a placeholder until the real build.

**Not done yet**: Places, Place, Check, About, Install and 404 only gained card depth; their layouts are as in v2. No real-device or screen-reader pass. Screenshots at 390 and 1280px, light and dark, are still to be captured for the handoff.

## 18 Nov 2026: "The data" gets its phone tab back
Owner feedback: in Filipino there was no tab for the data page.
- Cause: in Filipino the header showed the full nav only from 1320px (1140px in English). Below that it showed the tab bar, which had no tab for "The data" since My care took the fourth place.
- Tab bar: five tabs now, in this order: Find care, Check, Learn, Data, My care. This settles owner decision 7 in the My care build plan.
- Tab labels are short so five fit a 320px phone at 14px. EN: Find care, Check, Learn, Data, My care. FIL: Hanapin, Suriin, Alamin, Datos, Aking gamutan (FIL-REVIEW). The header and footer keep the full labels.
- Labels stay on one line. Only Filipino under 352px puts "Aking gamutan" on two. Tabs are equal width unless a label needs more room, and icons line up at the top.
- Header in Filipino: the full nav shows from 1240px (was 1320px) with tighter spacing: links 6px side padding and 2px apart, row gap 12px; from 1280px, 8px, 4px and 14px. This also stops the language switch running 38 to 43px into the right margin at 1320px and wider. English is unchanged.
- The same two numbers (1140 EN, 1240 FIL) now set the footer spacer (`SiteFooter`), the pinned Next on `Check` and the dot story's bottom allowance (`DotStory`). Those used 1000 and 1180, so between those widths the tab bar could cover the footer's last line and the Next button.
- Measured at 320, 330, 351, 352, 360, 390, 430, 568, 768, 1139, 1239, 1240, 1279, 1280 and 1440px, in English and Filipino, with Home and My care as the current page: no sideways scroll, no label broken mid-word, no tab narrower than 44px, and the header row stays inside its margins.
- `sw.js` VERSION `tbph-2026-11-18a`.

## My care additions (18 Nov 2026): more for the patient and the health worker
Owner feedback on design v3 (rated 10 out of 10): My care felt short for both sides. Built on v3's own components (cards, sheets, chips), with no layout changes to what was there.

**Patient (`MyCare.dc.html`)**
- How I feel: a daily check-in. The sheet lists ten choices ("I feel fine" plus nine complaints) and an optional note. Choosing "I feel fine" clears the others. Two complaints are flagged (yellow eyes or skin, blurred vision) and show "Tell your health worker today."; any other complaint shows "Tell your health worker about this."
- A missed dose: when a day in the last seven was missed and has no reason, a card asks what happened (forgot, felt unwell, ran out of medicine, away from home, something else).
- My weight: the latest weight, the change since the first one, and a small trend of up to six entries.
- Questions for my health worker: a list the person adds to; answers appear under each question.
- People I live with: how many, how many under 5, and whether they have been checked for TB. Counts only; no names or details of other people are kept.

**Health worker (`Doctor.dc.html`)**
- The list shows why someone needs a check-in ("Missed 3 of the last 7 days", "Reported: Yellow eyes or skin") and has a fourth filter, "Reported a problem".
- A patient's record adds: How they feel, Missed doses with the reason given, Check-ins, Questions with an Answer action, Weight, and People they live with.
- Log a check-in (phone call, text message, or home or clinic visit, with what was agreed). A check-in logged after the last missed day or flagged complaint clears "Needs a check-in" until something new happens.

**Rules (`tbph-care.js`)**
- `reason(id)` decides "Needs a check-in": two missed days in the last seven (or two in a row), or a flagged complaint in the last three days, unless a check-in was logged since.
- New functions: `feels`, `feelOn`, `setFeel`, `missed`, `setWhy`, `weights`, `addWeight`, `questions`, `addQuestion`, `answer`, `home`, `setHome`, `follows`, `addFollow`, and the label lists `FEEL`, `FEEL_FLAG`, `WHY`, `HOWS`, `LABELS`. The sample data key is `tbph-care-demo-v4`.
- `theme.css` adds `.c-spark` (weight trend) and `.c-pwhy` (reason line). `sw.js` VERSION `tbph-2026-11-18b`.

**For the consulting doctor to review** (all marked [REVIEW])
1. The list of complaints, and which two are flagged.
2. The two guidance lines: "Tell your health worker about this." and "Tell your health worker today."
3. The check-in rule above, including whether one flagged complaint should always raise it.
4. The reasons offered for a missed dose.
5. The household note reuses Check's sentence about screening people at home word for word.
- The app still only records. It gives no dose advice and does not interpret complaints or results.

**New strings (EN / FIL). All Filipino here is FIL-REVIEW.**
- How I feel / Ang pakiramdam ko; How do you feel today? / Kumusta ang pakiramdam mo ngayong araw?; Add how I feel / Ilagay ang pakiramdam ko; Change / Palitan; Last time, {d}: {x} / Huling beses, {d}: {x}; Tell your health worker about this. / Sabihin ito sa iyong health worker.; Tell your health worker today. / Sabihin ito sa iyong health worker ngayong araw.; Anything to add? (optional) / May idaragdag ka pa? (opsiyonal); Choose at least one. / Pumili ng kahit isa.
- Complaints: I feel fine / Maayos ang pakiramdam ko; Nausea or vomiting / Pagduduwal o pagsusuka; No appetite / Walang ganang kumain; Joint pain / Pananakit ng kasukasuan; Skin rash or itching / Pantal o pangangati ng balat; Numbness or tingling in hands or feet / Pamamanhid o pangingilig ng kamay o paa; Dizziness / Pagkahilo; Yellow eyes or skin / Paninilaw ng mata o balat; Blurred vision / Panlalabo ng paningin; Something else / Iba pa.
- Missed dose: You missed a dose on {d} / May hindi ka nainom noong {d}; Knowing why helps your health worker help you. / Makakatulong sa iyong health worker kung alam nila ang dahilan.; Say what happened / Sabihin ang nangyari; What happened? / Ano ang nangyari?; I forgot / Nakalimutan ko; I felt unwell / Masama ang pakiramdam ko; I ran out of medicine / Naubusan ako ng gamot; I was away from home / Wala ako sa bahay; Choose one. / Pumili ng isa.
- Weight: My weight / Aking timbang; Add my weight / Idagdag ang aking timbang; No weight recorded yet. / Wala pang naitalang timbang.; Up {n} kg since {d} / Tumaas nang {n} kg mula {d}; Down {n} kg since {d} / Bumaba nang {n} kg mula {d}; Same as on {d} / Katulad noong {d}; Weighed on {d} / Tinimbang noong {d}; Weight in kilograms / Timbang sa kilo; Enter a weight between 2 and 300 kg. / Maglagay ng timbang mula 2 hanggang 300 kg.
- Questions: Questions for my health worker / Mga tanong para sa aking health worker; Write them down so you remember at your next visit. / Isulat para hindi makalimutan sa susunod na pagbisita.; Add a question / Magdagdag ng tanong; Your question / Ang iyong tanong; Write your question first. / Isulat muna ang iyong tanong.; Asked {d}. / Itinanong noong {d}.; Not answered yet. / Hindi pa nasasagot.; Answered by {who} on {d}. / Sinagot ni {who} noong {d}.
- Household: People I live with / Mga kasama ko sa bahay; Not added yet. / Hindi pa nailalagay.; {n} people, {k} under 5 years old. Checked for TB: {c}. / {n} katao, {k} ang wala pang 5 taong gulang. Nasuri na sa TB: {c}.; all of them / lahat; some of them / ilan pa lang; not yet / wala pa; Add the people I live with / Idagdag ang mga kasama ko sa bahay; Update / I-update; How many people live with you? / Ilan ang kasama mo sa bahay?; How many are under 5 years old? / Ilan ang wala pang 5 taong gulang?; Have they been checked for TB? / Nasuri na ba sila sa TB?; Yes, all of them / Oo, lahat; Some of them / Ilan pa lang; Not yet / Hindi pa.
- Health worker: Reported a problem / May iniulat na problema; Missed {n} of the last 7 days / May hindi nainom sa {n} sa nakaraang 7 araw; Reported: {x} / Iniulat: {x}; Log a check-in / Itala ang pangungumusta; How did you reach them? / Paano mo sila nakausap?; Phone call / Tawag sa telepono; Text message / Text message; Home or clinic visit / Pagbisita sa bahay o klinika; What was agreed / Ano ang napagkasunduan; Last check-in: {d}, {how}. {note} / Huling pangungumusta: {d}, {how}. {note}; How they feel / Ang pakiramdam nila; Missed doses / Mga hindi nainom; No reason given yet / Wala pang ibinigay na dahilan; Check-ins / Mga pangungumusta; Questions / Mga tanong; Answer / Sagutin; Answer the question / Sagutin ang tanong; Your answer / Ang iyong sagot; Weight / Timbang; People they live with / Mga kasama nila sa bahay.

**Checked**: rendered at 390 and 320px in English and Filipino, light and dark, and in the Slate theme; the desktop two-pane view at 1280px; every other page re-run for errors and sideways scroll (none).

**Suggested next, not built**
- Health worker: set or change a patient's medicines, add a result, record the treatment outcome at the end, call or text the patient from the record, and search the list by name.
- Patient: tap a missed day in the month view to say why, a "Call my health center" button, a one-page summary to show or print, and a treatment supporter (a family member who helps).

**Fixes after an independent check (18 Nov 2026)**
- Defect: the How I feel sheet was cut off on short phones. On a 640px-tall screen its list got 332px for 612px of content, the sheet did not scroll, and the last choices, including both flagged complaints, could not be reached. Cause: the sheet body lays out as a grid whose rows could shrink, so the list was squeezed and clipped (`overflow: hidden`) and the body never overflowed. Fix: `.tb-sheet-body { grid-auto-rows: max-content; }` in `theme.css`. Measured before and after at 390 by 640 and 320 by 568: every row is reachable and the sheet scrolls. It was missed at first because the check used an 844px-tall screen where nine of ten rows fit.
- The How I feel sheet shows an empty box on each row that isn't chosen and a filled box with a tick on each that is (`.c-pickbox`), so it reads as choose-several. Choose-one sheets keep the single tick.
- The household sheet no longer lowers "under 5" to the total without saying so. It keeps the sheet open and says: "The number under 5 can't be more than the number of people." / "Hindi puwedeng mas marami ang wala pang 5 taong gulang kaysa sa bilang ng mga kasama mo." (FIL-REVIEW). `setHome` still clamps as a last guard.
- For the real build: the check-in rule compares dates, not times. A check-in logged in the morning would clear a flagged complaint reported that afternoon. Store a time with every complaint, missed dose and check-in, and compare times. The build plan says so.
- `tbph-sheet.js`: `open()` clears a leftover `data-state="closing"`, so a sheet opened just as the last one finishes closing can't stay invisible with the page locked. This fix exists only in the Claude Design project's copy, so export the handoff from that project, not from the earlier zip.
- `sw.js` VERSION `tbph-2026-11-18d`.
