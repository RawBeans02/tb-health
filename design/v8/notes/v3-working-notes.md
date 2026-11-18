# Design v3 working notes (internal)

## Project facts
- Root = unzipped TB-PH-design-v2. Skipped: design_handoff_tb_ph/prototype (duplicate), pipeline, support.js (runtime writes it).
- Archived, don't touch: `Home v3.dc.html`, `Color Directions.dc.html`, `Design System.dc.html`.
- Pages: Home, Places, Place, Check, Learn, Data(+DotStory), About, Install, 404, Account, MyCare, Doctor; shared SiteHeader, SiteFooter; `Themes v2`.
- theme.css: 6 themes (sky default, slate, kr, us, jp, v1), light+dark. Tokens `--tb-*`. Theme via `<html data-theme>`, `[data-theme-scope]` previews.
- Header: lang toggle + theme select (localStorage `tbph-theme`, event `tbph:theme`). Tab bar: home, check, learn, data, care with short labels (SiteHeader TABS); narrow < 1140 EN / 1240 FIL, and SiteFooter, Check (pinBottom) and DotStory (navH) use the same two numbers.
- My care pages use classes (c-*) in own <style>; tbph-care.js = sample data + rules (KEY tbph-care-demo-v2).
- Glass was JS-detected (state.glass) in Home + SiteHeader -> move to CSS class with fallbacks.

## Skill rules to honour
Mobile-native: hover only in `@media (hover:hover) and (pointer:fine)`; tap highlight off; 100dvh shells / 100svh heroes; inputs >=16px; touch-action manipulation; :active press scale .97 100-160ms; overscroll none (standalone) + contain on sheets; viewport-fit=cover + safe-area env(); user-select none on controls only; theme-color per scheme = colour at top of page; inputmode/autocomplete/enterkeyhint.
Motion: only transform + opacity; no `transition: all`; never scale(0) (start .95 + opacity 0); ease-out `cubic-bezier(.23,1,.32,1)`; sheet `cubic-bezier(.32,.72,0,1)`; on-screen move `cubic-bezier(.77,0,.175,1)`; press 100-160ms, UI < 300ms, sheets 200-500ms; transitions (interruptible) over keyframes; stagger 30-80ms; animated blur < 20px; no parent CSS var driving child transforms; reduced motion = cross-fade/none.
Sheets (Apple): grabber, swipe to dismiss (velocity > 0.11px/ms or > 1/3 height), 1:1 drag with pointer capture, rubber-band upward, interruptible, one sheet at a time, Cancel + Done (never Done alone), centred card on wide screens, scrim dims.
Glass (HIG liquid-glass): only on floating functional layer (header, tab bar, planner panel, sheets, badges); never glass on glass; content cards opaque; one tinted primary action per view; Reduce Transparency -> opaque, Increase Contrast -> solid + border; blur 20-40px, fill 60-80%, saturate 1.2-1.5.
A11y: text 4.5:1 (3:1 for >=18pt or bold >=14pt... we hold 4.5 for body); targets 44px; nothing by colour alone; focus ring kept.
Writing: labels say what happens; errors say what + how to fix; no em dashes; EN + FIL for every string; nothing truncates at 320px.
Break-ui: min-width:0 on text columns, flex-shrink:0 on badges/icons, overflow-wrap:anywhere on names/emails, tabular-nums on numbers, plurals.

## v3 decisions
- Light = sky refined, dark = slate refined, one direction. Other four themes keep working (new tokens get values for all).
- Lungs: token-coloured duotone via CSS masks from one small alpha sprite (shape / light / specular), aria-hidden.

## Assets and data facts (v3)
- Lungs: `icons/lungs-v3.webp` 58 KB, 1620x540 sprite of three 540px alpha masks: [0] shape, [1] light, [2] specular. Object bbox inside a tile: x 8.7%-91.1%, y 0.9%-89.8%. Rendered procedurally (signed-distance model, lit from above).
  Preview colours that looked right: light = lo #7396C2, hi #FFFFFF, spec #FFFFFF; dark = lo #8FB2E0 @ .24, hi #EAF2FF @ .46, spec #FFFFFF @ .85 (route line shows through).
- claims.json = {meta, sources, claims:[{id, topic, en, fil, sources, kind, data_key, year, use_on}]}.
  - `facilities` (use_on home): EN "The National TB Program runs over 3,300 TB-DOTS facilities. About 2,100 are accredited by PhilHealth (September 2026 list)." FIL "Higit 3,300 ang TB-DOTS facility ng National TB Program. Mga 2,100 dito ang accredited ng PhilHealth (listahan noong Setyembre 2026)."
  - `tx-success`: EN "84% of people who started TB treatment in 2023 were cured or finished it. DOH's target is 90%." FIL "84% ng nagsimula ng gamutan sa TB noong 2023 ang gumaling o nakatapos. 90% ang target ng DOH." data: tb-ph-data.json treatment_outcomes.new_and_relapse_2023.success_pct = 83.9
  - `tx-free` (use_on home), `test-network`: 2,929 TB testing sites (diagnostics_network.series last .diagnostic_sites).
- Learn.dc.html: h1 lines ~46/49 inside <header id="top">; grid L.cols. Data.dc.html: <main> starts with DotStory import, then #charts > #top.
- Check.dc.html pattern: Back top-left, "Step n of N" label, Next pinned (position:sticky; bottom:{{ pinBottom }}).
- Text-safety maths: dark muted #C6D5E6 needs bg luminance <= .105; ink <= .168; light muted needs bg L >= .625 (or darken muted). Use px (not %) for bloom y-positions; page wrappers are full page height.

## 17 Nov: live colours are the default (owner: "follow the current tb-ph.pages.dev color theme for now")
- theme.css: `:root` default = live palette (key v1, light + dark) with its own v3 tokens (atmosphere, chrome, glass, shadows, lungs). sky/slate apply only when chosen. Reset block = kr, us, jp. Storage key `tbph-theme-v3` (SiteHeader, Themes v2, DotStory).
- Live tokens confirmed in the attached production repo: tb-health/src/styles/tokens.css (light only in that checkout).
- Home hero geometry: `--tb-hero-x` (92% phones, 80% from 620px) centres both the lungs and the route (svg group .tb-hero-route shifts 12 units on phones). Text limit .tb-hero-text: 100% - 104px / 295px / 370px. Badges from 1200px.
- My care pages were rebuilt by splicing a new x-dc body under the existing <head> (keeps manifest, theme.css, pwa tags). Don't dc_write these pages: it replaces the head.
- Capture tool can't draw CSS masks (lungs show as a square) and my preview is dark and ~924px wide: to check light, delete the dark media rules in a screenshot step; to check other widths, measure inside same-origin iframes.
- Done: theme, SiteHeader, Themes v2, Home, Account, MyCare, Doctor, Learn/Data headline, card shadows on all pages, HANDOFF "Design v3". Left: Places/Place/Check/About/Install/404 layouts, sw precache of My care (not cached on purpose), screenshots for the handoff.

## 18 Nov: Data tab
- Measured (Atkinson 14px, 400/700): Find care 57.1/60.7, Check 38.2/40.3, Learn 35.1/36.7, Data 28.5/30.2, My care 48.1/51.5, Hanapin 51.2/53.6, Suriin 35.9/38.4, Alamin 43.1/46.2, Datos 35.2/37.4, Aking gamutan 92.6/99.3 (gamutan 54.2/57.3). Tab bar inner width = vw - 42.
- Header parts: brand 68.2, theme 44, language switch 161. Nav text total: EN about 520, FIL 697.6 (Home current).
- QA method: a throwaway wrapper DC that imports SiteHeader with ?lang and ?cur plus a page's helmet reset and fonts, loaded in same-origin iframes of fixed widths from a plain harness page that prints measurements as text. Standalone SiteHeader ignores the language click (default props win) and has no fonts. show_html can be refused once; call it again.

## 18 Nov: My care additions (built by another agent, synced here)
- Came back as `uploads/TB-PH-design-v3-my-care/`, built on the 18a zip. Seven files differed and were copied over the root: MyCare, Doctor, tbph-care.js (KEY `tbph-care-demo-v4`, so the saved demo session resets), theme.css (adds `.c-spark`, `.c-pwhy`), sw.js (`tbph-2026-11-18b`), HANDOFF.md ("My care additions"), reference/my-care-build-plan.md (six new tables, decision 8 complaints and reasons, decision 9 handover). Everything else was identical.
- MyCare adds: How I feel (pick sheet; checkbox rows reuse the stage-sheet row with a tick), missed-dose reason card, weight with a small trend, questions, household counts. Doctor adds: reason line in the list, "Reported a problem" chip, sections for feelings, missed doses, check-ins, questions, weight, household, and a Log a check-in sheet.
- Overview image from that agent: `uploads/TB-PH-my-care-additions.png`.
- Review notes, not acted on: (1) the How I feel sheet is multi-select but unselected rows show no empty box; (2) `reason()` compares dates, so a check-in logged the same day clears a flagged complaint reported later that day (the build should compare times).

## 18 Nov, second round with the other agent
- Their second package (`uploads/TB-PH-design-v3-my-care (1)/`) changed MyCare (`.c-pickbox` on choose-several rows via o.box / o.on / o.mark; household error `eHome5` instead of a silent clamp), theme.css (pickbox rules) and the build plan (`recorded_at` on feelings, `at` on check_ins, compare times, "no silent changes"). Merged here. Both review notes above are resolved.
- Only this project has the `tbph-sheet.js` open() fix. This project is the latest; export the handoff from here. sw.js `tbph-2026-11-18d`.
- run_script can't read paths with spaces and brackets such as "(1)": copy the folder to a plain path first (copy_files can), then diff.

## 18 Nov: export for Claude Code
- Root `README.md` is the start-here file for Claude Code (what the files are, reading order, rules that must survive the port). `design_handoff_tb_ph/README.md` has a banner saying it is the v6 spec.
- Zip folder: `export/TB-PH-design-v3-for-claude-code/` is a snapshot of the root without `uploads/`. It goes into the repo's `design/v8/` (the repo's convention is one folder per drop; `design/v7/` was the previous one). Rebuild the snapshot after any later change: delete the folder and copy again.
