# Step 16: the Learn figures (v9), and Design v2's shorter copy and motion

The lead's brief, 18 November 2026, from the owner's decision V30 ("Yes, 16 then 17") and the design drop in `design/v8/` (V24). The owner wrote no separate brief for this step, so the "done when" list below is the lead's. Step 17 (design v3 on the public pages) follows it.

Sources, in this order: `design/v8/HANDOFF.md` › "v9 (10 Nov 2026): visuals on Learn" and › "Design v2 (16 Nov 2026)" (its "Less text" and "Motion" parts only); the pack, `design/v8/design_handoff_tb_ph/reference/content-and-data-pack.md` (section "Learn visuals (v9)" and the "v2 copy trim"); the drop's prototype files at the top of `design/v8/` (`Learn.dc.html`, `Home.dc.html`, `Places.dc.html`, `Install.dc.html`, `Data.dc.html`, `tbph-core.js`, `theme.css`).

## 1. Copy on the drop

- Point the parity test at the drop: the pack and the v6 spec README (both at their old paths, now with moved lines), and the prototype files at the top of `design/v8/` (the v3 files), not `design/v8/design_handoff_tb_ph/prototype/` (the v8 copies, which the drop didn't replace).
- Remap every `pack:N`, `readme:N` and prototype ref. Most strings only moved: pack lines 189 to 799 by +54, 119 to 180 by −4, 105 to 114 by −2, the README by +2.
- Take the pack's new wording where it changed: `learn.l1_p2`, `learn.l7_p1` (its 2024 DR-TB estimate sentence goes, as in the pack; the "By the numbers" row `tx-dr` stays), `learn.l9_p2`, `check.introBody` (it keeps [REVIEW]).
- Remove what the figures now show: `learn.l2_p2`, `learn.l4_p2`. Learn's "By the numbers" drops `drivers-attributable` (L4) and `cost-catastrophic` (L9), as the prototype does.
- Re-cite, without changing text: `charts.d16_5` to `Data.dc.html`; `charts.d13_4` EN to pack:500.
- Design v2's "Less text" lives in the prototype files, not in the pack. The prototype's copy is the owner's design copy and an accepted source here, so take it, citing its file and line: `home.locNote`, `home.optAll`, `home.optNotSure`, `places.intro`, `install.lead`, `home.lede` (and Home's og:description), `care.rule`, `care.noXray`. The new Install lead names no Check, so one lead serves builds with and without Check: retire `install.leadNoCheck` only if check-links and launch-check stay clean.
- **Not yet:** the planner's three stop texts (`care.stopText_xray`, `care.stopText_test`, `care.stopText_meds`). Design v2 shortens them, but they're health copy under the clinical review, so they wait for the owner's answer. Keep the current texts. (Answered the same day: the owner said "Yes, ship them", V31. Step 16 ships Design v2's three texts with [REVIEW] kept.)
- `meta.checkDescription` FIL is derived from pack sentences the trim removed. Keep its text, note where it came from, and list it.
- Log every changed string in `docs/copy-overrides.md` (old and new, EN and FIL). Filipino taken from a prototype is flagged FIL-REVIEW, as before.

## 2. The seven Learn figures (v9)

- L1, L2, L3, L4, L6, L7 and L9, as in `design/v8/Learn.dc.html`, with the pack's "Learn visuals (v9)" strings.
- Static Astro and CSS, inline SVG only for icons: Learn ships no new client JavaScript, and every figure renders without it.
- Text stays at real sizes on a 320px phone; dark mode through the tokens; no information carried by colour alone.
- Each is a `<figure>` named by its visible `<figcaption>`. The drawings carry `role="img"` and the labels the prototype gives them. L4 is a text list with its bars `aria-hidden`; L9's grids are labelled by their own lines. No new label text.
- L4 and L9 read their numbers from `data/tb-ph-data.json` at build time (`risk_factor_attributable_cases_2024`, `patient_costs`), rounded as the prototype rounds them.
- Every figure's Filipino is FIL-REVIEW. The L6 figure is part of the L6 [REVIEW]: its 7 strings join the release gate's [review] list (13 to 20).

## 3. Motion

Design v2's motion, as design v3's `theme.css` refines it (the later section wins):
- A press keeps step 15's opacity 0.82 and adds `scale(0.97)` on buttons, `summary` and the button, tab, radio, checkbox and switch roles, with no motion preference only.
- Colour changes are instant; opacity and transform ease over 140 ms (`--tb-ease`).
- In-page jumps scroll smoothly; pages cross-fade with cross-document view transitions (fade out 150 ms, in 240 ms).
- Under reduced motion, all of it is off and the end states show.
- Only transform and opacity animate. V23 stands: no spring or rubber band on the Filters sheet.
- Update the tests that pin the press (`tests/unit/phone-feel.test.ts`) with a reference to V30, and make tests that scroll or focus at once wait for the scroll to settle. Don't delete or loosen them.

## Not in this step

Design v2's themes and theme switch (V25); its TB lab data slot (Data2Care, an outside service); everything from "Design v3" and "18 Nov 2026" in HANDOFF (step 17); My care (V28).

## Done when (the lead's)

- Parity passes against the drop, with 0 failures, and every changed string is in `docs/copy-overrides.md`. check-dashes and check-links are clean.
- Learn shows the seven figures without JavaScript and gains no client JavaScript; nothing scrolls sideways at 320 and 390px, in English and Filipino, light and dark; axe passes on Learn in light and dark.
- Screenshots of every route, in both languages, at 390 and 1280px, light and dark, match step 15's set except on the pages whose copy or figures changed, and those are listed.
- A unit test shows only transform and opacity transition; reduced motion shows end states.
- Every suite passes: unit, `npm run check`, both full builds, the sample build, chromium, webkit, pwa, iphone and pixel.
- `npm run launch-check` reports the [review] list (20) and the review queues; the counts go in the report.
