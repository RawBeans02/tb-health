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

1. **Palette (V25).**
   - Light values stay exactly as in `src/styles/tokens.css`, and dark values stay the live ones (V16 to V19).
   - The lead compared `theme.css`'s `v1` blocks (light :39–95, dark :556–612) with `tokens.css`, mapping `--tb-accent` to `--teal` and so on.
     - Every light value is equal.
     - In dark, one value differs: the accent hover is `#2A878C` in `theme.css` and `#288287` on the site. V16 chose `#288287`, and that stands.
   - Add only design v3's new tokens, with the `v1` values: the atmosphere (`--tb-canvas-bg`, `--tb-map-bg`), `--tb-hairline`, `--tb-card-shadow`, `--tb-float-shadow`, the glass fills, `--tb-chrome`, `--tb-lung-*` and the motion curves. Name them in the site's own scheme.
   - If any other value turns out to differ from the live palette, stop and report.
2. **No themes.** Ship no `data-theme` attribute, no `tbph-theme-v3` storage key and no theme switch button (V25).
3. **theme-color.** The two metas follow `--tb-chrome` (`#DCE6E5` light, `#13272C` dark), as the owner's scope says. This replaces HANDOFF's "the theme-color metas were already the live colours" (flagged under V24 to V29). The manifest's colours stay as they are (V7: the manifest stays light).
4. **Five tabs (V27).**
   - Put the order Find care, Check, Learn, Data, My care in the one ordered list in `src/lib/nav.ts`.
   - Check shows only in builds with Check, as today.
   - My care is the fifth entry, but never live in this step: no page and no environment switch (V28). If the types need a label for it, use HANDOFF's ("My care" / "Aking gamutan", FIL-REVIEW); it renders nowhere. A unit test pins the order with each flag on and off, and shows that a hidden tab leaves no gap.
   - Tab labels are HANDOFF's short ones (EN: Find care, Check, Learn, Data; FIL: Hanapin, Suriin, Alamin, Datos, all FIL-REVIEW). The header and footer keep the full labels.
   - **How to show the tab-bar items of the owner's list.** The test copy has three tabs, a build with Check has four, and the designer measured five.
     - Test three tabs (the build without Check) and four (the build with Check).
     - Test five by adding the fifth tab's markup inside the test only, with HANDOFF's labels, so nothing ships.
     - Each test covers 320 to 1440px: no label breaks mid-word, no tab is under 44px wide, and nothing scrolls sideways.
     - Take the header and tab-bar screenshot pairs on the build with Check. List the prototype's fifth tab and its theme switch as differences.
5. **Breakpoints.**
   - 1140px (EN) and 1240px (FIL) replace 1000px and 1180px everywhere those numbers are used: the header, the footer spacer, Check's pinned Next and the dot story's bottom allowance.
   - Filipino gets HANDOFF's tighter header spacing: 6px link padding, 2px apart, 12px row gap; from 1280px, 8px, 4px and 14px.
   - Use one source for the two numbers, so they can't drift apart. With no new dependency, that may be a unit test that pins every place the numbers appear, in the CSS and in scripts.
6. **Home hero.**
   - Follow `Home.dc.html`. The headline is its copy; if a string isn't in the pack or HANDOFF, cite the prototype file and line, as step 16 did.
   - Self-host Atkinson Hyperlegible Next 500 from the Fontsource package that's already installed (`node_modules/@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-500-normal.woff2`, 12.6 KB), through the existing `fontProviders.local()` entry. Download nothing. Preload it only on pages whose first screen uses it (Home's headline), not on every page as 400 and 700 are.
   - The lungs are decorative: hidden from assistive technology, not the largest paint, and never preloaded ahead of the text. Each colour comes from a `--tb-lung-*` token. If the image fails to load, nothing may show in its place. They're precached, as the drop's `sw.js` does.
   - **The precache budget (the lead's call).** The precache is at 60 of its 60 entries (`scripts/build-sw.mjs`, PLAN.md's "Precache ≤ 60 entries and ≤ 3 MB"; B92). The lungs (58.5 KB) and the 500 font file add two entries. Raise the entry limit to exactly 62 and keep the 3 MB limit. Change it in `build-sw.mjs` and PLAN.md, citing this brief. Any other overrun, of entries, bytes or any other budget, is a stop. Never raise a number to get past one.
   - Build the badges from `data/tb-ph-data.json` at build time: `diagnostics_network` for its latest year, and `treatment_outcomes.new_and_relapse_2023.success_pct`, rounded. Take the years in their labels from the data too. HANDOFF gives the strings. They show from 1200px, and phones download nothing extra for them.
     - Their numbers must agree with the claims the site already shows. The testing sites are 2,929 in 2024 (claim `test-network`, `diagnostic_sites`), not the 992 rapid-test sites. Treatment success is 84% (claim `tx-success`: 83.9 rounded to a whole number).
     - If the prototype reads a different field or rounds differently, stop and report.
   - The red "you are here" dot leaves the backdrop (V26). It stays on "Use my location" and at the start of the route results.
   - **Text on the backdrop.** The owner wants the headline and lede on the backdrop, and no small text there. axe doesn't measure text on a gradient, so a unit contrast test carries this, in both schemes, against the backdrop's least favourable stop (bloom included):
     - Every text below display size, the lede included, reaches 4.5:1.
     - The headline reaches 3:1 and stays at least 24px at 320px. Weight 500 isn't bold, so 24px is the large-text line.
     - The lead's numbers, with the site's values:
       - TB red on `#DCE6E5` is 4.58:1;
       - Muted on `#DCE6E5` is 4.92:1;
       - dark Muted on `#1A3037` is 5.40:1;
       - dark red on `#1A3037` is 4.65:1;
       - TB red on the light backdrop's darkest stop, `#D6E2E1`, is 4.40:1.
     - If any text below display size fails, stop and report. Don't change a colour.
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
    - A prototype string that replaces a pack string has origin `override`, with a note naming the pack's line. This was settled in step 16's review (`places.intro`).
    - No health copy changes in this step. If one would, stop and report.
12. **Screenshot pairs with the prototype.**
    - Render the prototypes as `_handoff/JR-RESUME.md` describes. They load React and fonts from CDNs: viewing only, and nothing from them goes into the site.
    - Serve `design/v8` from Node inside the capture script; don't leave a server running.
    - Use a fresh browser context, so no saved theme applies (the default theme is the live palette).
    - Put each pair side by side, and list every difference with its reason (for example: no theme switch, step 16's copy, live dark values).
    - "Match" means same layout, same type, same colour roles, and every difference explained.

## Standing rules a new builder needs

- **Dark mode and print.** Dark rules go in `@media screen and (prefers-color-scheme: dark)`, and print stays light (V7, V16 to V19). A few colours never change: the Film screen, the Call 911 button, the summary image and the map tiles.
- **Files that don't change:**
  - `design/` (owner rule);
  - `data/`;
  - `package.json` and the lock file (no new dependency, nothing downloaded).
- **Guarded jobs:**
  - Run heavy jobs one at a time through `_handoff/lowmem-run.sh` with `GUARD_NO_DOCKER=1`, and browser suites one spec file at a time.
  - Exits 97, 98 and 99 mean retry later. Never clear `/tmp/kitamo-heavy.lock`.
  - Step 16's chain scripts are the templates: `~/Documents/tb-health/_local/step16/verify-16.sh`, `verify-16b.sh` and `verify-16-worst.sh`.
  - Evidence goes in `~/Documents/tb-health/_local/step17/`, which isn't in git.
- **What stays with the lead:**
  - The builder doesn't deploy, push, or edit `docs/decisions.md` or `docs/owner-queue.md`.
  - Stops come back to the lead.
  - Synthetic data only, everywhere.
  - Timestamps come from `date`.

## Order of work

1. **Baseline, before any edit,** at this brief's commit (step 16's code; the brief's commits change docs only):
   - the full chain, as step 16 ran it;
   - the ten-page Lighthouse run (mobile and desktop, light and dark);
   - a list of the client scripts each route loads.
   
   Two of the owner's done-when items need this before-state. It's also the first full run since step 16's review fixes, of which only six spec files were rerun.
2. **Foundations, then a hand-back.** Build in this order: tokens and atmosphere, `--tb-chrome` and theme-color, card depth, glass and its fallbacks, the 500 weight, the five-tab list, short labels and the breakpoints. Then stop and report to the lead before starting the Home hero.
3. **On the lead's word:**
   - the Home hero and badges;
   - Learn's and Data's display titles and the dot story's opening line;
   - design v3's own motion;
   - the screenshot pairs;
   - the full verification and the report.

## Not in this step

My care in any form beyond the tab-list entry (V28). Design v2's other themes and the theme switch (V25). Data2Care (an outside service). The stakeholder reference images (kept out of the repository). The clinical review and the Filipino review.

## Done when (the owner's list above, plus the lead's)

- Every item of the owner's list, with evidence in the report: test names, screenshot paths and the measured numbers.
- Every suite passes: unit, `npm run check`, both full builds, the sample build, chromium, webkit, pwa, iphone and pixel, and worst.spec after `npm run build:worst`.
- `npm run launch-check` still reports [review] 20 and the review queues; the counts go in the report.
- Lighthouse mobile, light and dark, on the ten pages step 15.7 measured (`scripts/lighthouse.mjs`, `docs/AUDIT-build.md` › "Lighthouse, light and dark (15.7)") plus /fil/learn (step 16), compared with those numbers.
- For the report only: before-and-after screenshots against step 16's set (`~/Documents/tb-health/_local/step16/screens/after-16/`). Every page changes in this step, so this comparison shows the change; it can't catch a regression. The prototype pairs and the tests do that.
- Pages that loaded no client JavaScript at the baseline still load none (the owner's budget line), and no other page loads more than at the baseline unless the report says why.
- The test copy's checklist for the owner adds:
  - Learn's L4 bars have width on the deployed copy (the CSP hash);
  - the press and the page cross-fade on a phone, including a language switch halfway down a page;
  - the glass on an iPhone and an Android phone.
- The deploy is the lead's. The builder stops at a verified build, and the lead prepares the noindex test copy's line for the owner.
