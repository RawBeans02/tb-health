# Step 17: design v3 on the public pages

The lead's brief, 18 November 2026, for the owner's section 3 of the 18 Nov prompt ("Build now: design v3 on the public pages") and decision V30 ("Yes, 16 then 17"). Step 15 (the fix pass) and step 16 (the Learn figures, Design v2's shorter copy and motion) have both run; this step builds on step 16's branch.

## The owner's words (18 Nov 2026, section 3, verbatim)

> Run this as one step, using the next free step number, on `build/NN-design-v3`.
> The rules are the same as before:
>
> * The builder writes no new copy.
> * It stops only for an open question, new text, an outside service or data download, or failing tests it can't fix.
>
> This step builds on the earlier fix pass and the Learn visuals step. If either hasn't run, tell me before starting.
> Scope. The details are in `HANDOFF.md` under "Design v3" and "18 Nov 2026".
>
> * Atmosphere and depth:
>    * The page background runs from Map ground to Canvas by 960px, with the soft bloom.
>    * White groups get a hairline and a soft shadow (`--tb-card-shadow`).
>    * The browser-bar colour follows the top of the page (`--tb-chrome`: `#DCE6E5` light, `#13272C` dark).
>    * The palette's light values stay exactly as they are in `src/styles/tokens.css`.
> * Glass: build the equivalents of `.tb-glass`, `.tb-bar` and `.tb-float`. They turn solid in CSS alone, with no JavaScript check, when blur is missing or the person asks for less transparency or more contrast.
> * Home hero:
>    * The headline and lede sit on the backdrop. The headline is Atkinson 500, up to 88px, so self-host that weight.
>    * The planner is a glass panel.
>    * `icons/lungs-v3.webp` is decorative and coloured by the `--tb-lung-*` tokens.
>    * The three stops sit below the lungs.
>    * The two glass badges appear from 1200px.
> * Header and tab bar:
>    * Tab labels are short.
>    * The full nav shows from 1140px in English and 1240px in Filipino.
>    * The same two numbers set the footer spacer, Check's pinned Next button and the dot story's bottom allowance.
> * Learn and Data: display-size titles.
> * Card depth only on Places, Place, Check, About, Install and 404. Their layouts don't change.
> * Motion: as described under "Motion" in Design v2 and in Design v3. Animate only transform and opacity, and switch everything off under reduced motion.
> * Copy: take it from the content pack in this drop and the string lists in `HANDOFF.md`. Point the parity test at the pack in `design/v8`.
> * Don't ship:
>    * the theme switch and the five other themes
>    * the `view` and `demo` review switches
>    * `support.js` and `tbph-qr.js`
>    * the three My care pages
>
> Done when:
>
> * Screenshots: paired screenshots match the prototype.
>    * Home, the header and the tab bar: 320, 390, 768, 1140, 1240, 1280 and 1440px, in English and Filipino, light and dark.
>    * Every other page: 390 and 1280px.
> * Home hero:
>    * The headline and lede never overlap the lungs at 320, 390, 768, 1000, 1280 or 1440px.
>    * No small text sits on the backdrop. The headline's contrast there is acceptable at display size only.
> * Tab bar: no label breaks mid-word, no tab is narrower than 44px, and nothing scrolls sideways from 320 to 1440px.
> * Contrast: the contrast test covers the new colour pairs listed under "Design v3".
> * Glass: tests show it turning solid in each of the three fallback cases.
> * Budgets:
>    * The lungs image stays under 60 KB and doesn't delay the largest paint.
>    * Lighthouse mobile scores are unchanged or better.
>    * Layout shift stays at or below 0.1.
>    * Pages that had no client JavaScript still have none.
> * Accessibility: axe passes on every route in light and dark, and reduced motion shows end states.
> * Deploy: a preview deploy with `noindex` is up for my check. Production deploys only after my OK.

## Sources, in this order

- `design/v8/HANDOFF.md`: "Design v3 (17 Nov 2026)" and "18 Nov 2026: The data gets its phone tab back". Their string lists are copy sources.
- `design/v8/theme.css`: take only the default theme's values (key `v1`, the live palette) and the v3 tokens, glass classes and motion it defines for that theme. Ignore Sky, Slate, `kr`, `us` and `jp`.
- The drop's top-level prototypes: `Home.dc.html`, `SiteHeader.dc.html`, `SiteFooter.dc.html`, `Learn.dc.html`, `Data.dc.html`, `DotStory.dc.html`, `Check.dc.html`, and the six card-depth pages (`Places`, `Place`, `Check`, `About`, `Install`, `404`). Also `icons/lungs-v3.webp`, `sw.js` and `manifest.webmanifest`.
- `design/v8/README.md` (it ranks these sources), and the v6 spec `design/v8/design_handoff_tb_ph/README.md` for structure and logic where HANDOFF is silent.
- The owner's decisions V24 to V31 in `docs/decisions.md`. V23 still stands: no spring or rubber band on the Filters sheet.

## The lead's calls where the sources leave a gap

1. **Palette (V25).** Light values stay exactly as in `src/styles/tokens.css`. Dark values stay the live ones (V16 to V19). Add only design v3's new tokens, with the `v1` values: the atmosphere (`--tb-canvas-bg`, `--tb-map-bg`), `--tb-hairline`, `--tb-card-shadow`, `--tb-float-shadow`, the glass fills, `--tb-chrome`, `--tb-lung-*`, and the motion curves. Before using any of them in dark mode, check that its dark value agrees with the live dark palette. If it doesn't, stop and report.
2. **No themes.** Ship no `data-theme` attribute, no `tbph-theme-v3` storage key and no theme switch button (V25).
3. **theme-color.** The two metas follow `--tb-chrome` (`#DCE6E5` light, `#13272C` dark), as the owner's scope says. This replaces HANDOFF's "the theme-color metas were already the live colours" (flagged under V24 to V29). The manifest's colours stay as they are (V7: the manifest stays light).
4. **Five tabs (V27).**
   - Put the order Find care, Check, Learn, Data, My care in the one ordered list in `src/lib/nav.ts`.
   - Check shows only in builds with Check, as today.
   - My care is the fifth entry, but never live in this step: no page and no environment switch (V28). If the types need a label for it, use HANDOFF's ("My care" / "Aking gamutan", FIL-REVIEW); it renders nowhere. A unit test pins the order with each flag on and off, and shows that a hidden tab leaves no gap.
   - Tab labels are HANDOFF's short ones (EN: Find care, Check, Learn, Data; FIL: Hanapin, Suriin, Alamin, Datos, all FIL-REVIEW). The header and footer keep the full labels.
5. **Breakpoints.**
   - 1140px (EN) and 1240px (FIL) replace 1000px and 1180px everywhere those numbers are used: the header, the footer spacer, Check's pinned Next and the dot story's bottom allowance.
   - Filipino gets HANDOFF's tighter header spacing: 6px link padding, 2px apart, 12px row gap; from 1280px, 8px, 4px and 14px.
   - Use one source for the two numbers, so they can't drift apart.
6. **Home hero.**
   - Follow `Home.dc.html`. The headline is its copy; if a string isn't in the pack or HANDOFF, cite the prototype file and line, as step 16 did.
   - Self-host Atkinson Hyperlegible Next 500 from the Fontsource package that's already installed (`node_modules/@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-500-normal.woff2`), through the existing `fontProviders.local()` entry. Download nothing.
   - The lungs are decorative: hidden from assistive technology, not the largest paint, and never preloaded ahead of the text. Each colour comes from a `--tb-lung-*` token. They're precached, as the drop's `sw.js` does.
   - Build the badges from `data/tb-ph-data.json` at build time: `diagnostics_network`, latest year, and `treatment_outcomes.new_and_relapse_2023.success_pct`, rounded. Take the years in their labels from the data too. HANDOFF gives the strings. They show from 1200px, and phones download nothing extra for them.
   - The red "you are here" dot leaves the backdrop (V26). It stays on "Use my location" and at the start of the route results.
7. **Glass.**
   - Build three classes, or their equivalents in the site's CSS.
   - They turn solid in CSS alone in three cases: no `backdrop-filter` support (an `@supports not` query), `prefers-reduced-transparency: reduce`, and `prefers-contrast: more`. Under forced colours they're solid too.
   - V18 still stands: over the Places map in dark mode, the header and tab bar are solid.
   - Test each case. Use a unit test on the CSS where a browser can't emulate the case, and an e2e test where it can (Chromium can emulate `prefers-reduced-transparency` through CDP).
8. **Card depth.** On Places, Place, Check, About, Install and 404, card depth is the only change. On every other page, follow the prototype for which white groups carry `--tb-card-shadow`.
9. **Display titles.** Learn's and Data's titles use the display style. The dot story's opening line is medium weight (500), up to 68px.
10. **Motion.**
    - Step 16 built Design v2's motion with design v3's `theme.css` values (140 ms, `--tb-ease`). HANDOFF's "180 ms" for Design v2 is superseded by it.
    - This step adds design v3's own motion: the stop discs fill with opacity and transform only, plus anything else `theme.css` gives the default theme.
    - Only transform and opacity animate (the owner's words, which also replace Design v2's "colour" in that list).
11. **Copy.**
    - Parity already reads the drop (step 16).
    - New strings: the tab labels and the badges, from HANDOFF.
    - Nothing from My care, the theme names or the review banner ships.
    - Every new string goes in `docs/copy-overrides.md` only if it overrides something. Otherwise its source in the dictionary is enough.
    - No health copy changes in this step. If one would, stop and report.
12. **Screenshot pairs with the prototype.**
    - Render the prototypes as `_handoff/JR-RESUME.md` describes. They load React and fonts from CDNs: viewing only, and nothing from them goes into the site.
    - Serve `design/v8` from Node inside the capture script; don't leave a server running.
    - Use a fresh browser context, so no saved theme applies (the default theme is the live palette).
    - Put each pair side by side, and list every difference with its reason (for example: no theme switch, step 16's copy, live dark values).
    - "Match" means same layout, same type, same colour roles, and every difference explained.

## Not in this step

My care in any form beyond the tab-list entry (V28). Design v2's other themes and the theme switch (V25). Data2Care (an outside service). The stakeholder reference images (kept out of the repository). The clinical review and the Filipino review.

## Done when (the owner's list above, plus the lead's)

- Every item of the owner's list, with evidence in the report: test names, screenshot paths and the measured numbers.
- Every suite passes: unit, `npm run check`, both full builds, the sample build, chromium, webkit, pwa, iphone and pixel, and worst.spec after `npm run build:worst`.
- `npm run launch-check` still reports [review] 20 and the review queues; the counts go in the report.
- Lighthouse mobile, light and dark, on the ten pages step 15.7 measured (`scripts/lighthouse.mjs`, `docs/AUDIT-build.md` › "Lighthouse, light and dark (15.7)") plus /fil/learn (step 16), compared with those numbers.
- Step 16's screenshots (`~/Documents/tb-health/_local/step16/screens/after-16/`) are the baseline for the before-and-after set.
- The test copy's checklist for the owner adds:
  - Learn's L4 bars have width on the deployed copy (the CSP hash);
  - the press and the page cross-fade on a phone, including a language switch halfway down a page;
  - the glass on an iPhone and an Android phone.
- The deploy is the lead's. The builder stops at a verified build, and the lead prepares the noindex test copy's line for the owner.
