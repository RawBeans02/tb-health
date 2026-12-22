# JR resume — TB Health

## Now (23 Dec 2026): Find care's map, opened again and after "Try again": live (V45)
- **Live** since 23 Dec 2026 at 01:37:33, as deployment 47a8b63d (`main` 2996851), on the owner's yes (R9). The lead's record is `docs/release-2026-12-23.md`.
- **Left as it is:** if only the map's style file fails to load, no "Try again" shows. It was so before.

## Before that (17 Dec 2026): Home's same-town rows on `build/32-home-in-town`: live (V44)
- **Live** since 17 Dec 2026 at 14:28:51, as deployment acf7a73c (`main` d031293), on the owner's yes (R8). The lead's record is `docs/release-2026-12-17.md`.
- **The work:** the lead's local brief and its addendum (17 Dec, 08:26), on main `43c5394`. V40 carried to Home and the place page. The report is in the builder's local notes, ending in a STATUS line.
- **Done, one local commit:**
  - `inTypedTown` in `src/lib/core/route.ts`: Find care's rule, now used by Places (`filterPlaces`, same behaviour), Home's route and the place page.
  - **Home:** a row in the typed town says "In {town} · " and its sector, with no distance. The heading leaves out "The nearest is … away." when the nearest row is in the typed town. `Home.astro` passes Find care's `rowInTown` to the island; no new words.
  - **Place page:** no distance when `?near=` matches a place in the clinic's own town. The town is taken as Home and Find care take one from `near`: matched, then from its label. No link on the site adds `near` to a place page (Q4a), so this covers only an address typed or shared by hand.
- **Tests:** unit cases in `town-first.test.ts`. `home.spec` has a "your town (V40)" block: Quezon City in English and Filipino, Baguio City with a La Trinidad row, the province Bulacan, and "Use my location" at Quezon City's point. The 320 px test now also runs in Filipino. `place.spec` checks a typed `?near=`. The old Quezon City heading is updated in `home.spec` and `pwa.spec`.
- **For the lead:**
  - `dark.spec` and `qa.spec` open Bangued's page with `near=Bangued`, its own town, so that page now shows no distance there. Neither spec checks the distance, and neither was run.
  - `worst.spec`'s moved rows have no town code, so it doesn't show the new badge.
- **Every node, npm or npx command went through the guard.** Nothing pushed or deployed.

## Before (11 Dec 2026): the website's line is final for the handover
- `main` carries V1.3.0 (0636d6f, live as deployment 7e439b11), the note's test follow-ups below (tests only) and the lead's docs: the V1.1.0 and V1.3.0 records, R6, R7 and V43 in `docs/decisions.md`, and in `docs/HANDOVER.md` the versions table, the way back for each release, a way to release without the Keychain, and a note that pushing to GitHub doesn't deploy. Lines that named home folders or local work files now say where those notes live in words.
- Nothing on the website is being built. Next, only on the owner's word and the lead's brief: the website rebuilt to the owner's new design zip.
- The chatbot proof is in `chat/` on `build/24-chat-proof`, apart from the site (V42, V43).

## Before (8 Dec 2026, 04:40): the passed-date note's test follow-ups on `build/22-note-tests`: done, for the lead
- **The work:** the lead's follow-up brief, tasks 1 and 2, on `0636d6f` (V1.3.0's tip). Task 3 was the lead's own, `tests/unit/list-date.test.ts` on `build/21-site-words`. Tests only. The report is the JR's follow-ups report in the local notes folder, ending in a STATUS line.
- **Done:**
  - `eb772ef`, a fixed clock. `tests/e2e/fixtures.ts` gains `FIXED_NOW` (7 Dec 2026, 10:00 in Manila) and an opt-in `fixedNow` option, which calls `context.clock.setFixedTime`.
    - The whole file in atmosphere, chevrons, dark, depth, focus, no-check, privacy, pwa, qa, screens and textsize.
    - Only where a place page opens in place ("place page" describe), phone (its place test) and worst (the phone matrix).
    - `screens.spec.ts`'s header says why.
  - `4023987`: `textsize.spec.ts` checks Bangued with the note at 1 Jan 2027 00:00 in Manila, in English and Filipino, at the matrix's sizes.
- **The proof passed:**
  - Each changed spec ran once with the shared time at 2 Jan 2027 and a probe of every page's own `Date`. Every page read it, and the note showed where due.
  - Then every changed spec ran as committed, in its own project.
  - unit 2,947 with the map package set; check 0 errors; `dist/` identical to `0636d6f`.
- **For the lead:**
  - `place.spec` is opted in, though the brief said it already fixed the clock (only its note tests did).
  - `textsize` can't run on WebKit: it sets the text size through Chromium's DevTools protocol, so every test skips there.
  - A fixed `Date` stops Leaflet's `Date`-timed tile fade and pans; nothing tested depends on them today.
- **Every node, npm or npx command goes through the guard.** No new heavy step on Tue 8 Dec from 21:00 to 22:10. Nothing pushed or deployed.

## Before (7 Dec 2026, 23:00): the clinic map's fix-up on `build/20-find-map`: done, stopped at the `dist/` check for the lead
- **The work:** the lead's review of `772e465`, a local brief for the fix-up: approved with a fix-up. Report: the "Fix-up" section of the map report in the builder's local notes, ending in a STATUS line.
- **Done in `b425d44`:**
  - The tie-break: `cityTowns` in `src/lib/core/geo.ts`, used by `buildGazetteer` and prepare-data's join. Rizal (Marcos) is Dr. Jose P. Rizal; Kabuntalan (Tumbao) stays Kabuntalan.
  - Row 2049 reads "Northern Kabuntalan".
  - `clinic-towns.test.ts` takes the map package's folder from `TBPH_MAP_PACKAGE` and skips its boundaries tests, saying so, without it.
  - The count rule and the Manila rule are unchanged, as the lead answered.
- **The proof at `b425d44` passed:**
  - unit 2,947 with the package set; check; dashes;
  - both builds with the budgets, and `region-counts.json` identical;
  - place, places and home on Chromium and WebKit.
- **Stopped at `dist/` (report F1):** 7 chunks and 192 pages changed by renamed chunk names only, beyond the brief's expectation. Also for the lead (F2): two older docs still name the notes folder.
- **Every node, npm or npx command goes through the guard.** No new heavy step on Tue 8 Dec from 21:00 to 22:10. Nothing pushed or deployed.

## Before (7 Dec 2026, 22:10): the clinic map (V39, V40) for V1.3.0 on `build/20-find-map`: Parts 1 and 2 done, waiting on the lead
- **The work:** the lead's local brief for the map (its top boxes win), in the worktree `tb-health-calm`, on the lead's base `14d0830` (`build/21-site-words`, V41). The report is in the builder's local notes, ending in a STATUS line.
- **Part 2, done:** `89ba1a1` (task 6: one teal pin per town, the count from 10 places, a 44 px tap area, `data-markers` counting towns) and `0da5455` (task 7: your town first, "about {km} away", the count line "{n} places").
- **The review's fixes:** `772e465`.
  - The count is drawn in the site's font, not Leaflet's Helvetica.
  - The six city groups in one town (City of Manila, Taguig City, San Juan City, Navotas City, Malabon City, Lapu-Lapu City) carry their town, which `resolveOrigin` uses only when one is typed by its own name. "Manila" gets "your town first". "Cubao, Metro Manila" typed on Places doesn't, but it does when it comes from Home's "See more" link as "City of Manila" (report, "For the lead" item 13: the lead's call).
  - The worst-case list's rows go onto Quezon City's point, without their town code.
  - Tests: every label finds the same place before and after the town points.
- **The full proof passed at `772e465`:**
  - unit 2,941; check 0 errors; dashes; both builds with the budgets (in the builder's local notes); `region-counts.json` identical;
  - `dist/` list in the builder's local notes;
  - every public browser file on Chromium (603 passed), plus the pwa, iphone and pixel projects;
  - WebKit: places, place, home, dark, privacy;
  - worst.spec on Chromium; PROMPT.md's checks on the real build;
  - screens after, and their diffs, in the builder's local notes: only the footer moves outside Find, place and Data.
- **Waiting on the lead** (report, "For the lead"): the Rizal (Marcos) tie-break (ready, items 1 and 7), a count from 9 places (item 9), and the Manila rule (item 13).
- **Every node, npm or npx command goes through the guard**, waiting outside the lock first. No new heavy step on Tue 8 Dec from 21:00 for about an hour.
- **Nothing pushed or deployed.** The owner runs pushes and merges.

## Before (7 Dec 2026, 20:50): the clinic map (V39, V40) for V1.3.0 on `build/20-find-map`: Part 1 done, Part 2 next
- **The work:** the lead's local brief for the map (its top boxes win), in the worktree `tb-health-calm`, on the lead's base `14d0830` (`build/21-site-words`, V41). The report is in the builder's local notes, ending in a STATUS line. Gates: Part 1 by Wed 9 Dec night, both parts by Thu 10 Dec night.
- **Part 1, done, one commit per task:** `a79ca24` (the towns joined by row at town centres: `data/clinic-towns.json`, `scripts/import-clinic-towns.mjs`, the join in `prepare-data`), `3e8c4d3` (directions never use a town point; amended from `89964d2` for a type fix), `1e09ec0` (DOH's region names, the Data chart's second caption), `7e1efcc` (the notes and "· in {town}"), `1523038` (the footer's boundaries credit).
- **Part 1's proof passed at `1523038`:** unit 2,915; check 0 errors; `check-dashes`; `build` and `build:sample` with the budgets (in the builder's local notes); `region-counts.json` byte-identical; `dist/` list in the builder's local notes; `places`, `place`, `home` on Chromium and WebKit, `data` on Chromium. Logs are in the builder's local notes.
- **Next, Part 2:** task 6 (one teal pin per town in `src/islands/placesMap.ts`, the count inside the bigger pins, a 44 px tap area, `data-markers` counting towns) and task 7 (your town first, "about {km} away", the count line), then the full proof, the screens after and the report.
- **Every node, npm or npx command goes through the guard**, waiting outside the lock first. No new heavy step on Tue 8 Dec from 21:00 for about an hour.
- **Nothing pushed or deployed.**

## Before (7 Dec 2026, 17:20): the website's words (V41) built by the lead on `build/21-site-words`
- **The owner's answers** (7 Dec, by 16:45) to the design chat's replies are V40 (the map), V41 (the note's and the website's words) and V42 (the rest), in `docs/decisions.md` at ed81384. This branch builds V41 on ed81384, in one commit. Local; nothing pushed or deployed.
- **What changes:**
  - the passed-date note says what the list shows, with the clinic's date (`{date}`);
  - About: the lede without the outcome claim, the updates line (WHO's 2026 report is out; the site shows the 2025 report; the list's date), the WHO and PhilHealth source lines, and "Version {v}";
  - Data: `method2` on WHO's 2026 report, and the two source lines at the end of the methods;
  - the browser bar (theme-color): #FFFFFF light, #161618 dark. The manifest keeps #F1F3F4.
- **New files:** `src/lib/list-date.ts` (the list's date, typed once) with `tests/unit/list-date.test.ts`, which ties it and the note's words to every row's `source_updated` (the JR's note follow-up 3, now done); `src/lib/version.ts` (the release number; `launch-check` names it, and HANDOVER's "Each release" says to set it and tag the commit).
- **The proof:** unit 2,868 of 2,868; `npm run check` 0 errors; `build:sample` (links, dashes, budgets); Chromium `place`, `about`, `data`, `dark`, `no-js`, `depth`, `focus`, `chevrons`, `qa`, `textsize`; WebKit `place`, `about`, `data`.
- **Tags (local, pushed with Friday's line):** v1.0.0 on 9e48e7c, v1.1.0 on c6d85a7 (V41).
- **Ships** with V1.3.0 (the map), or alone as V1.1.1 if the map drops. Set `src/lib/version.ts` to the release's number first.
- **Still open:** the reuse terms themselves (O12; `launch-check` lists it); who refreshes the clinic list, and how often; FIL-REVIEW on every new Filipino line.

## Before (7 Dec 2026): the passed-date note (V39) built on `build/20-passed-date`, stopped for one line in V39
- **The work:** the lead's local brief for the note, in the worktree `tb-health-calm`, on the lead's eb28c71 (V39). The report is in the builder's local notes, ending in a STATUS line.
- **Commits:** `3272ee6` (the note, `launch-check`, the four docs lines, the tests) and `c7ea556` (the no-JS check reads the rendered text).
- **What it does:** once a clinic's accreditation date is before today in Asia/Manila, its place page shows the note under "Accreditation until". `PlaceDetails` decides it in the browser (the rule is `accrPassed` in `src/lib/place-details.ts`), so the offline shell shows it the same way, and without JavaScript the date shows and the note doesn't. The key is `place.accrPassed`. `launch-check` prints the counts under "For information" (V39).
- **Stopped on one thing:** V39 doesn't quote the note's two lines, so `parity.test.ts` fails `place.accrPassed` (en and fil), as it would any string citing a decision that doesn't quote it. `docs/decisions.md` is the lead's; the report gives the bullet to paste into V39. Then parity passes with no code change.
- **The proof** (logs in the builder's local notes): unit 2,851 of 2,853 (the two parity lines); `npm run check` 0 errors; `build:sample`; `check-dashes`; `launch-check`; Chromium `place`, `places`, `no-js`, `qa`, `dark`, `shell` passed (the guard stopped `qa` three times and `dark` once for memory first); WebKit `place` passed. Screens are in the builder's local notes.
- **Next:** the lead pastes the V39 line and reruns parity. The rest of the map (the lead's local brief) waits for the lead's word; don't start it.
- **Nothing pushed or deployed.**

## Before (6 Dec 2026, 06:10 PST): the calm colours (V38) done on `build/19-calm-colours`, waiting on the lead and the owner
- **The work:** the lead's local brief and answers for the colours, in the worktree `tb-health-calm`, on top of 836d552. The report is in the builder's local notes, ending in a STATUS line.
- **Commits:** `2d98dc2` and `3e0629f` (task 1, the palette, with the lead's answers 3 and 4), `d846a79` (task 2, TB red's roles: titles `--title`, "you are here" `--here`, the wordmark `--brand`, Learn's "Myth" label `--secondary`), `cab9cf3` (task 3, the map's markers and the comments), `0f8f1f2` and `dccc3e9` (task 4, the tests). Task 5 changed nothing: every docs hit is a dated record, an answered question or the owner queue.
- **The proof passed** at the tip (logs in the builder's local notes):
  - unit 2,840; `npm run check` 0 errors; `check-dashes`; `build:sample`;
  - `dist/`: 223 files, only renamed assets, `sw.js` and 208 pages that differ only by asset names;
  - every public browser file on Chromium, and pwa, phone (pixel) and no-check;
  - WebKit: the brief's four and every changed file. The guard stopped some files for memory, and they passed on a rerun. `dark.spec` failed once with a cancelled `facilities.json` fetch, then passed.
- **The screens after:** light and dark, in the builder's local notes, 80 pairs, every size unchanged. The browser-bar images (the lead's answer 5) are there too.
- **Next:** the lead reviews; the owner sees the screens. A push or release waits for the owner's yes in Acc Admin's chat. The map (the lead's local brief) waits for Acc Admin; don't start it.
- **Nothing pushed or deployed.**

## Before (6 Dec 2026, 03:10 PST): the calm colours (V38) stopped at task 2 on `build/19-calm-colours`
- **The work:** the lead's local brief for the colours, in the worktree `tb-health-calm`, on top of the lead's 836d552. The report is in the builder's local notes, ending in a STATUS line.
- **Done:**
  - **Task 0, the baseline at 836d552.** Unit 2,785, check 0 errors, `build:sample`. The `dist/` hashes and the screens before (40 light, 40 dark) are in the builder's local notes.
  - **Task 1, the palette in `src/styles/tokens.css`, commit `2d98dc2`.** It is calm's values plus V38's adjustments. `--rule`, `--chrome` and `--call-911-hover` keep today's values until the lead decides.
- **The unit suite is red at `2d98dc2` by the brief's order**, until task 4: 60 tests, in tokens, contrast and pwa.
- **Stopped at task 2, as the brief says,** on two points:
  - Learn's "Myth" label (`learn.css:304`) fits none of TB red's four roles;
  - calm's light control edge on separator grey is 2.89:1, under AUDIT-v6's 3:1, and V38 doesn't cover it.
  The report also asks the lead about `.fig-end`, `--rule`, `--chrome`, `--call-911-hover`, the map popups and `--on-ink`.
- **Next, after the lead's answers:** task 2 (TB red's roles), task 3 (the hard-coded colours, the map's markers first), task 4 (tests), task 5 (docs), then the proof at the tip.
- **Nothing pushed or deployed.** The owner sees the screens before any push or release.

## Before (22 Nov 2026, after the release): design v3 is live; My care continues on `build/18-my-care`
- **Released:** steps 16 and 17 went live on 22 Nov 2026 at 22:55:55, as Cloudflare deployment 09307cdc of 9e48e7c (`docs/release-2026-11-22.md`).
  - The test copy (deployment 99800336, 21 Nov) and the live site both passed `post-deploy-check`. The live site's run ended at 23:40:04, with nothing incomplete.
  - The owner's decisions:
    - R5: the 20 [review] strings, for this release only;
    - V36: My care is built now, on the plan's recommended defaults;
    - V37: the five overnight calls stand.
- **My care:** the builder works on the local branch `build/18-my-care` in `tb-health-sr`, from `_handoff/JR-MY-CARE.md` on that branch. None of it is in the site.
- **Folders (23 Nov 2026):** the owner keeps at most two folders per project in the Documents folder. `tb-health` is the main checkout. Everything else is in `tb-health_work/`: the push checkout `tb-health-launch`, the My care worktree `tb-health-sr`, the plan worktree, the release and test clones and the pipeline runs. New clones and worktrees go there too.
- **Still the owner's:**
  - the clinical review of the [review] strings;
  - the items in `docs/owner-queue.md`;
  - for My care: any Cloudflare resource or push, an SMS provider, Workers Paid, which Cloudflare account, the DPO and the handover.

## Before (21 Nov 2026, 05:20): step 17 to production this morning; the skip link fixed (V35, 799eb04)
- **The plan (the owner, through the Account Admin, 04:30):**
  - Step 17 goes live before about 12:00 Manila. Everything the owner runs is ready by about 09:30.
  - SR, the Sr. Builder, works with the lead in its own worktree (`tb-health-sr`, branch `sr/overnight`).
  - Overnight the Account Admin decides design and app questions for the owner. Each decision is logged in the local notes on the owner's Mac.
  - Every push and anything Cloudflare still waits for the owner.
- **The skip link, V35** (the owner's "Yes, fix it", by 04:19):
  - 799eb04 hides it by its own height: `bottom: calc(100% + 16px)`, and on focus `top: 8px; bottom: auto`. Not a transform: the motion rule (V30) eases every link's transform.
  - The measurement came first (in the local notes on the owner's Mac). At the default 16px, Filipino's link showed 8px on pages 220px wide or narrower. From 28px, both languages showed at every width. That corrects 20 Nov's "up to 24px it stays hidden", which held from 320px wide only.
  - Checks:
    - the negative control fails 10 of 12 in Chromium and Filipino's 16px row in WebKit;
    - shell 48 Chromium / 36 WebKit; focus 8/8; textsize 68;
    - screenshots 40 of 40 identical in each scheme;
    - unit 2,785; check 0 errors.
  - Docs: `docs/AUDIT-build.md` (step 17), `docs/decisions.md` (V35) and `docs/owner-queue.md`.
- **Overnight D1 to D5,** decided by the Account Admin for the owner, as the lead recommended. No code changes:
  - D1: Data's title at 99.
  - D2: the location note stays short.
  - D3: Check's three items wait while Check is off.
  - D4: the reference images stay out.
  - D5: no Linux check this release.
  - They go into `docs/decisions.md` once the owner confirms.
- **The pre-production gate passed on 8a883db** (SR, 04:45 to 05:13; in the local notes on the owner's Mac). 8a883db was a local commit with the same code, redone as 9e48e7c before anything was pushed:
  - unit, check; every e2e file in both engines; qa in dark; pwa, iphone, pixel and no-check;
  - the test copy's build;
  - the production build: release-check stops on [review] alone and passes with `--accept=review`.
  - Correction (22 Nov): 9e48e7c, the commit that carries this section, does more than correct what the docs said about the test copy. It also records V35's checks and the overnight decisions. The gate ran again on 9e48e7c (05:23 to 06:11) and passed, identical to the first run.
- **Next:** the morning package (in the local notes on the owner's Mac) goes to the Account Admin, pinned to this commit:
  1. push the two branches;
  2. the test copy at this commit (it supersedes `test-copy-lines.md`'s 4eb6500 lines);
  3. the lead's check of the copy;
  4. the owner's production yes, with `--accept=review` and D1 to D5;
  5. `main` fast-forwarded from c69318c;
  6. production, then the lead's check of the live site.
- **Still the owner's:** the pushes, Cloudflare, the production OK after the test copy, accepting the 20 clinical-review strings for this release, the zoom phone check, and My care decisions 1 to 6 and 9.

## Before (20 Nov 2026, 23:30): the large-text fix before production (8f01e7b); the test copy waits on the owner
- **The test copy:** the owner said "Yes, deploy it" (by 22:34) for 4eb6500. The lead passed it on to the Account Admin, which asked the owner once in its own chat; it runs lines 1 to 4 of the test copy's lines file (in the local notes on the owner's Mac) only on the owner's yes there. At 23:30 nothing was pushed. Line 5 (post-deploy-check) is the lead's.
- **The large-text fix, 8f01e7b on 4eb6500 (not pushed, not in the test copy):**
  - It hides the route and its stops at `@media (max-width: calc(10em + 64px))`.
  - The lead's sweep came first (in the local notes on the owner's Mac). Home's text was measured against the route, the stops and the lungs, at every default size from 16 to 32px, 320 to 1600px, plus 160 to 310px zoomed: 698 cells.
  - It found 18 crossings, all Filipino and all on the route. Their edge is about 10 × the default size + 40px. 12em would have missed 200px at 16px.
  - Checked at 8f01e7b (`verify/chain.log`):
    - the negative control fails on the clearance;
    - hero 60 Chromium / 39 WebKit; textsize 68; screenshots 40 of 40 identical in each scheme; unit 2,785; check 0 errors;
    - the sweep after the fix: 0 problems, smallest clearance 38px;
    - Lighthouse Home and `/fil` 100, as before;
    - before/after shots in `shots/`.
  - Chromium's element and full-page screenshots drop a CDP default size back to 16px, so the shots are window screenshots.
- **Found, pre-existing:** the skip link hides at `top: -64px`, so from a 26px default text size it peeks out (Filipino at 320px, 38px). From 28px it shows in both languages (`skip.txt`). In the owner queue, with the lead's offer to fix it before production.
- **Open: whether phones reach either case.** The measured conditions are a 28 to 32px default text size at 320 to 360px wide, and the default 16px at 160 to 200px wide. Whether iOS Safari's aA zoom or Android's text scaling narrows the page, raises the default size, or does something else isn't known. The owner's zoom check on the test copy (owner queue) answers it. If phones only enlarge the text, the rule may not fire there: measure that case next.
- **Next:** the owner's yes in the Account Admin's chat. Then line 5, the live check. Production only on the owner's OK, built from 8f01e7b and the docs commit after it.

## Before (20 Nov 2026, 16:36): step 17 done for the test copy; the lead's calls on the builder's items
- **The lead checked the hand-back:** 8564ade..6b119fb touches no file in design/, data/ or the packages; hero.spec's full-width phone test was replaced by the route-casing test, not loosened; Home's pairs at 320 (Filipino), 390 (English) and 768px (dark) match.
- **The lead's calls:**
  - `scripts/lighthouse.mjs` measures only with its own browser (35fe0ed): it stops on a taken port 9333, checks its headless browser answers there before each page, keeps Lighthouse from launching one (CHROME_PATH /usr/bin/false) and counts a report only if it names that browser. Checked with a real page, with the port held, and with nothing on the port (Lighthouse's own launch fails, no browser starts): two local logs (the gate and the no-launch check).
  - `/fil/learn`'s 99: V33 covers it (the same page and title; noted under V33).
  - Data's 99 and +0.16 s LCP from its 500 title: asked of the owner (owner queue), since V33 names Learn only.
  - V34 recorded in decisions.md ("Accept it", 20 Nov 15:11).
  - **Deferred to before production:** Filipino's headline at a 32px default text size at 320px reaches the route's centre line (red on teal 1.06:1 light, 1.77:1 dark); at 360px it stays on the casing (15.6px), clear of the teal. The planned fix: `@media (max-width: 12em)` hides `.hero-route` and the `.map-dot`s (12em is 384px at a 32px default, 288px at 24px, 192px at 16px, so nothing changes at the default size); a Chromium test (CDP font sizes 24, 28 and 32px; 320, 360, 390 and 414px; both languages) that no headline or lede line crosses a route that shows; then hero.spec in both engines, textsize.spec, the screenshot compare (expect 40 of 40) and Home's and `/fil`'s Lighthouse.
  - Data's charts relayout on phones (+5,288px at 390px, live too): the owner queue's later list.
- **Next:** the owner's yes for the test copy (its lines file, in the local notes on the owner's Mac); then the large-text fix; production only on the owner's OK.

## Before (20 Nov 2026, 16:06): step 17's review fixed; the deferred items done
- **The review's fixes on build/17-design-v3 (not pushed):**
  - 774ef61 (High): below 768px the headline and lede keep the prototype's reservations clear of the route. hero.spec has a route-casing test (English and Filipino, 320 to 767px); it fails on 8564ade in 6 of 14 cases and passes now.
  - 0a426fc: the header and tab bar are solid over Check's Film, with a test.
  - 0ca8364: the comments say what V32 and V33 decided, and the audit's notes (launch-check's [review] 20, the badges' markup as a departure).
  - Then: the audit (V34, the calm Lighthouse, the 20 Nov QA) and this file.
- **Verified at 0ca8364** (logs in the builder's local notes):
  - unit 2,783; Chromium 558 passed; WebKit 372 passed; 0 failed;
  - qa in dark, pwa, iphone, pixel, no-check and the test copy pass;
  - screenshots: only Home at 390px changed.
- **Lighthouse against 15.7** (reports in the builder's local notes; every report checked for its browser and its scheme):
  - Home and /fil: 100 on phones; desktop 100 with the lungs at 0.6 s (V34).
  - Learn: 99 (V33). /fil/learn: 99 against the live code's 100; whether V33 covers it is the lead's call.
  - Data: 99, the same as the live code today; its LCP is +0.15 s from the 500 title.
  - Places: CLS 0.
  - The 19 Nov 06:00 run came from a stray browser that Lighthouse had launched on port 9333 (cause in the report).
- **Prototype pairs:** 92, every difference explained (in the builder's local notes).
- **For the lead:**
  - Data's 99 and /fil/learn's 99 (V33 names Learn only).
  - `scripts/lighthouse.mjs` trusts whatever answers on 9333.
  - At a 32px default text size, at 320 and 360px, the Filipino headline reaches the route (audit, accepted risks).

## Before (19 Nov 2026, 06:16): step 17 built on build/17-design-v3, two items deferred
- Built and verified: the foundations, the atmosphere test, the discs' motion, Learn's and Data's display titles (Learn 99, V33), and Home's hero with V32 (f51c657: lungs from 768px only, not precached, limit 61; the badges solid in dark, an accessibility fix the drop doesn't have). The full chain at f51c657 passed (logs in the builder's local notes); docs/AUDIT-build.md has the step 17 section.
- Deferred: the prototype screenshot pairs (after the usage reset, 20 Nov 13:00 Manila), and a calm Lighthouse rerun against 15.7: the 06:00 run drew its light pages dark and swung Home between 96 and 100 for the foundations' build too.
- `wip/17-hero` and `wip/17-hero-v32` are superseded by f51c657 (the lead can delete them).

## Before: Paused at 21:51, 18 Nov 2026: step 17 item 3 under way (the quiet window)
- The lead's go for item 3 came at about 21:40 (the stop on Check's progress bar accepted, as option a). Committed: the foundations through 04e90a8; the lead's 505e40c on top.
- Half-done, not committed: `tests/e2e/atmosphere.spec.ts`, the atmosphere measurement as a Chromium test with named exceptions. Passed once, 10 of 10. Before committing: a negative check (remove an exception, it must fail), then `--repeat-each=10`.
- Next: the Home hero (lungs, badges from the data, the 500 preload on / and /fil only), the display titles, the stop discs' motion, the prototype pairs, the full chain, Lighthouse against 15.7, AUDIT-build.md's step 17 section, the report (in the builder's local notes).

## Now (18 Nov 2026): step 17's foundations built; stopped on one contrast value, waiting on the lead
- **Step 17** (the lead's brief `docs/step-17-design-v3.md`, design v3 on the public pages) is on `build/17-design-v3` in `tb-health-launch`, cut from 17651f3. Not pushed, not released. Report and evidence: in the builder's local notes (the report; the verification chain, run with a label, and its logs for the baseline and the foundations; screenshots of both).
- **Done (items 1 and 2 of the brief's order of work, and the lead's six answers of 18 Nov):** the baseline at 17651f3; bars.spec's WebKit flake fixed (a settle after the first focus) with the real-reader check as a test; Places' footnotes below the first screen while the list loads (CLS back to 0); design v3's tokens and the page's atmosphere; the theme-color metas on `--chrome`; card depth on every white group; the glass classes (`.glass`, `.glass-bar`, `.glass-float`) and their fallbacks (no blur, less transparency, more contrast, forced colours; V18 kept); the Atkinson 500 weight (precache limit 62, not preloaded yet); five tabs in one ordered list with HANDOFF's short labels (My care never live, V28); the breakpoints 1140 and 1240px from `src/lib/breakpoints.ts`; the header's language pill. The B69 language-switch test waits for the cross-fade's jump (a pre-existing flake).
- **Stopped (the lead's answer 5: under 3:1 on the atmosphere is a stop, a design value):** in dark, Check's progress bar (the done part, Teal #22777C) is 2.97:1 on the atmosphere at 320px, 3.01:1 from 360px (3.53:1 on the flat canvas before step 17). Nothing changed for it; the lead decides (report, Questions 1). Measured with a diagnostic spec in the builder's local notes.
- **Also in the report:** launch-check's list of check-only strings gained `chrome.tab_check` (df650d7, a fix to the five-tab part); /data's 99 on a phone is the same on the live code today (an A/B on three builds).
- **Next, on the lead's word:** the Home hero and badges (preload the 500 on Home only; the lungs make the precache 62), Learn's and Data's display titles and the dot story's opening line, design v3's own motion, the screenshot pairs with the prototype, the full verification and the report. The ten older glass tokens are kept, unused: a later clean-up.

## Before (18 Nov 2026): step 16 built and its review fixed
- **Step 16** (the lead's brief `docs/step-16-learn-visuals.md`, from V30) is on `build/16-learn-visuals` in `tb-health-launch`, cut from 71d1c51. Not pushed, not released. Its report and evidence are in the builder's local notes (the report, the verification script and its logs, screenshots after step 16).
- **What it does:** the parity test reads the design v3 drop (V24) and every ref is remapped; the v2 copy trim and Design v2's shorter copy, the planner's three stop texts included (the owner's answer of 18 Nov 2026, which the lead records as V31; [REVIEW] stays); the seven Learn figures (v9) as static HTML and CSS (`src/components/LearnFigure.astro`), whose L6 strings bring the [review] list to 20; Design v2's motion as design v3's `theme.css` refines it (press scale, 140 ms ease, smooth in-page jumps, cross-document view transitions, all off under reduced motion); `install.leadNoCheck` retired. Every string is logged in `docs/copy-overrides.md` › "Step 16: the drop".
- **The lead's review** (nothing High) is fixed in 24f32dc to 3026251: Data's in-page jumps scroll smoothly and aim again when the charts move; the figures fit at 320px with a 32px default text size (L9's floor, L3's end labels); tests for the cross-fade and all seven figures in forced colours; `places.intro` is an override; `docs/AUDIT-build.md` has a step 16 section (the durable record, with the departures and accepted risks). The lead recorded V31 (a62f712).
- **Next:** the lead's word on the fixes; then step 17 (design v3 on the public pages, V30). Not in step 16: the themes and theme switch (V25), the Data2Care lab slot, My care (V28).

## Before (13 Nov 2026): step 15 is live
- **Step 15, the v8 fix pass, went live on 13 Nov 2026** at https://tb-ph.pages.dev: `main` moved from the launch commit, 27526c8, to ddb4317, released from a fresh clone (deployment 2789bb48). The record is `docs/release-2026-11-13.md`. The brief is `docs/step-15-fix-pass.md`, the decisions are V6 to V22, R3 and R4 in `docs/decisions.md`, and the QA, Lighthouse and design review are in `docs/AUDIT-build.md` (its step 15 section).
- **What's left:**
  1. The owner's phone check (R4) is done: "check done, its great, even the night mode" (13 Nov). Fix anything reported later from "The device list (step 15)" in `docs/AUDIT-build.md`, each fix in its own commit, released after the owner's yes.
  2. The owner's open questions in `docs/owner-queue.md`: "Now" (step 15's defaults, each the owner's to overrule), "Before a later release" and "After the launch".
  3. The clinical review (Check, Learn L6 and the route's six stop strings) and the Filipino review stay open; the [REVIEW] and FIL-REVIEW flags stay until each is recorded.
- **The way back:** HANDOVER's "Rolling back" (the launch is deployment 381d34e7).
- **The sections below stop at step 14,** and the session addresses under Contacts are out of date. The detailed handover for the next lead is in the local notes on the owner's Mac (kept out of git). Ask the owner who leads now.

## Done
- Folder, git repo and builder rules (`CLAUDE.md`) set up. Remote: https://github.com/RawBeans02/tb-health (owner pushes).
- Claude Design handoff v6 imported into `design/design_handoff_tb_ph/` (30 Oct 2026).
- Handoff studied in full: README, every prototype page, `tbph-core.js`, the content pack, SOT checklist, audit and notes, data files, pipeline scripts (read, not run) (30 Oct 2026).
- `docs/PLAN.md` written (30 Oct 2026): stack choice (Astro 7 static + Preact islands + TypeScript + plain CSS tokens, self-hosted fonts, Workbox SW, Vitest + Playwright, npm), a 15-step build plan with the Home planner as the first full slice, and owner questions with defaults. The Account Admin relayed §7.1 to the owner on 30 Oct 2026.
- Review status: a five-angle independent review (spec coverage, rules/privacy, stack facts, sequencing/tests, owner questions) was started on 30 Oct but **failed**: the Mac slept and lost the network, and no critic returned findings. Only the stack critic's lookups were recovered. Its corrections were applied to PLAN.md §3 and §4.5: CSP through Astro's `security.csp` hashes, `Referrer-Policy: strict-origin-when-cross-origin` (OSM tiles need a Referer), the SW source bundled before `injectManifest`, npm instead of the old Homebrew pnpm 9, explicit style units for Preact 11. The other four angles were never reviewed; rerun them if the owner or Account Admin wants.
- Committed on branch `plan/build-plan` (4 Nov 2026). The owner pushed it the same day, and it tracks `origin/plan/build-plan`. Pushes stay with the owner, through the Account Admin.
- 4 Nov 2026: the four review angles that failed were rerun (spec coverage, rules/privacy, sequencing/tests, owner questions), each with a skeptic verify pass. There were 46 findings, no blockers, and every serious one was confirmed or partly confirmed. PLAN.md was rewritten to match:
  - §4.2 language design: links stay in the page's language, toggle links, in-place switch only where state would be lost, saved-choice redirect;
  - one Place renderer + `place/404`;
  - shared UI parts in `src/ui/` as Preact;
  - CSP and PWA attributes from step 1/2;
  - service workers blocked in default tests;
  - an explicit precache;
  - a synthetic 2,100-row fixture;
  - the run shape on the 8 GB Mac and the visual-check method;
  - the host treated as a data processor;
  - no builder-written copy;
  - Q3 premise corrected, Q2/Q4–Q8 reworded, new Q9–Q13, D23–D25.

  Results sent to the TB Health lead.
- **4 Nov 2026: plan approved**, Q2/Q3 answered (`docs/decisions.md`, lead's file). PLAN.md marked approved on `plan/build-plan` (`ba3ee92`).
- **4 Nov 2026: step 1 (scaffold) built** on `build/01-scaffold`, **approved by the lead** the same day with no changes (installer pin added after review):
  - Astro 7.4.5 static (`trailingSlash: 'never'`, `build.format: 'file'`), Preact 11.1.1, TypeScript 6.0.3 strict, `security.csp` on (meta tag, hashes; img/font/connect `'self'` only, no OSM until Q5).
  - `tokens.css` (all README tokens), `global.css` (reset, focus, links). Fonts through Astro's fonts API from the Fontsource packages, woff2 only, with metric-matched fallbacks.
  - Icons copied to `public/icons/`; BaseLayout with the prototype's head tags; a placeholder `/`.
  - `data/` copied from the handoff. `scripts/prepare-data.mjs` validates the data, writes the slimmed `public/data/facilities.json` and `src/generated/region-counts.json` (both git-ignored), with `--synthetic` for 2,100 fake rows. Place ids pass through unchanged as a **Q6 stub**. The gazetteer comes in step 3 with the ported core.
  - Vitest (9 tests for prepare-data), Playwright (Chromium + WebKit, service workers blocked, fixed synthetic geolocation without permission), `scripts/serve-dist.mjs` (slashless files, 308 for `/x/` and `/x.html`, nearest `404.html`).
- **4 Nov 2026: step 2 (shell, languages, 404) built** on `build/02-shell` (cut from `build/01-scaffold` after `b05b89a`):
  - `src/lib/i18n.ts` (`toLang`, `href`, `pagePath`), `src/lib/nav.ts` (one route list; `TBPH_CHECK=false` drops Check from nav, tab bar, footer, shortcuts, Q9), `src/lib/dates.ts` (footer date = newest data-file `generated`), `src/lib/anchor.ts`.
  - `SiteHeader`, `SiteFooter`, `LangToggle` (two links, `aria-current`, Q2a), `src/styles/chrome.css` (CSS breakpoints keyed on `<html lang>`, glass fallbacks), `src/styles/ui.css` (frame, H1, buttons). Every colour is a token (dark mode, V2, drops into `tokens.css`).
  - `src/scripts/prepaint.js`: first thing in `<body>` (after the CSP meta), hash added with `Astro.csp.insertScriptHash`; Q2b redirect + `data-standalone/online/platform`. `src/scripts/lang.ts` (toggle links), `src/scripts/inplace.ts` + `InPlaceLanguage.astro` (in-place switch for Home/Places/Check; island sets `html[data-lang-switch="inplace"]`, listens for `tbph:lang`).
  - Dictionaries in `src/content/` (`types.ts` format: en, fil, origin, src refs, flags). Parity test `tests/unit/parity.test.ts`; `docs/copy-overrides.md`; `scripts/launch-check.mjs`; `scripts/check-links.mjs` runs after every build (its `PENDING` set lists pages from later steps: remove each as it lands).
  - 404 and `/fil/404`; Home placeholders at `/` and `/fil`.
  - Tests: 101 unit, 20 Playwright (Chromium 20 pass; WebKit 19 pass + 1 Chromium-only skip). `tests/e2e/fixtures.ts` fails any test on a CSP violation, console error or uncaught exception (`test.use({ expectedErrors })` for expected 404 notes).
  - Visual check against `404.dc.html` at 320/390/1280 (EN) and 390/1280 (FIL): same H1, header, footer and page heights. Pairs in `visual-check/step2/` (git-ignored).
- 4 Nov 2026: merged the lead's `lead/owner-batch-3` (V1–V5: v7 design, dark mode, no em dashes, 1555 verified, new claims). `claims.json`'s `meta.generated` is now 2026-11-04, so the footer reads "Last updated 4 November 2026".
- 4 Nov 2026: **lead approved step 2.** Lead's reading of Q9 (36eba91): `TBPH_CHECK=false` also unpublishes /check and drops in-content links to it; `check-links` enforces it in such builds (3970d13).
- **4 Nov 2026: step 3 (planner logic port) built** on `build/03-core`:
  - `src/lib/core/`: `text.ts` (norm, titleCase), `phone.ts`, `facility.ts` (types, prepare, offers), `geo.ts` (km, buildGazetteer, withKeys, matchPlace, distanceLabel), `route.ts` (resolveOrigin, route), `links.ts` (directionsUrl, homeQuery, readHomeParams), `data.ts` (loadFacilities: no sample fallback, retry refetches). No copy in core: the "about"/"mga" prefix and all STR strings move to dictionaries in step 4 (after v7, which changes some).
  - Owner fixes: text under 2 characters matches nothing (Q4 a); an emptied field doesn't reuse an old fix (Q4 b); referral note only when no confirmed X-ray site exists (Q13). Not yet: Retry/`?loc=gps` re-prompt is Home island behaviour (step 4). Left as in the prototype (not approved): "QC" doesn't match; 2-letter text still matches by substring ("ab" → 6 rows); typed-city distance 0 → "about 1 km".
  - `prepare-data`: Q6 ids (`placeKey`, `assignPlaceIds`), `data/place-ids.json` registry (recorded for the sample with `--accept-ids`), optional `data/place-aliases.json`, `public/data/gazetteer.json` (compact; rebuild keys with `withKeys`). Published rows carry the derived id; the PhilHealth row id is dropped.
  - Tests: 132 unit across 4 files (`npm test`); e2e unchanged (Chromium 20, WebKit 19 + 1 skip).
- **4 Nov 2026: step 4 (Home) built** on `build/04-home`:
  - `src/islands/Planner.tsx` (owns all of `<main>`), `src/ui/parts.tsx` (Chip, SectorBadge, InfoLine, LinkRow), `src/styles/home.css`, `src/content/home.ts` + `care.ts` (place-card strings shared with Places/Place; stop texts flagged REVIEW per Q3), `src/lib/core/locate.ts`, `src/views/Home.astro`.
  - Behaviour: location only on a tap (also `?loc=gps`); URL via `homeQuery` (matched place or gps flag; emptied field clears them); the URL's `near` applies once, on the first successful load, and never over typed text; "Try again" shows the loading line; the in-place switch is on while a fix is held (`html[data-lang-switch]`); "Not sure yet?" link dropped when `TBPH_CHECK=false`.
  - Visual check vs `Home.dc.html` (empty, Quezon City, far GPS 18.565/120.79) at 390/1280 EN and 390 FIL: all measured positions and page heights identical. Pairs in `visual-check/step4/`.
  - Known: Safari's datalist takes the first Enter while it has suggestions (native, as in the prototype); `text-wrap: pretty` on all paragraphs (README) breaks a few lines differently from the prototype.
- **4 Nov 2026: step 5 (Places) built** on `build/05-places`:
  - `src/islands/Places.tsx` (owns `<main>`, always in-place language switch), `src/islands/placesMap.ts` (Leaflet 1.9.4 from npm, loaded as a classic script on "Map" so "Try again" works in Safari; a TileLayer subclass swaps Leaflet's `data:` blank GIF for `/icons/empty.gif`), `src/lib/core/places.ts` (filterPlaces, regionOptions, provinceOptions, activeFilters), `src/ui/controls.tsx` (SegmentedControl, Select with a masked self-hosted chevron, Switch, LocationField, FacilityRow, BottomSheet: inert background, scroll lock, Escape on document, swipe), `src/content/places.ts`, `src/styles/places.css`.
  - CSP `img-src` adds `https://tile.openstreetmap.org` only (Q5). Tests serve tiles locally.
  - README over prototype: prefixed chips read "Chest X-ray: ✓ Offers this" (README:208); the prototype put the ✓ first.
  - WebKit reports its own `<select>` internals as a style-src violation; the test fixture allows exactly that message in WebKit only (Chromium still catches ours).
  - CSS order: page stylesheets can load before `ui.css`, so shared rules (e.g. `.frame--back`) live in `ui.css`.
  - Visual check vs `Places.dc.html` (list) at 390/1280 EN and 1280 FIL: identical positions and heights. Filter/sort on 2,100 synthetic rows: under 0.5 ms.
- 4 Nov 2026: **lead approved steps 3–5.** Owner's search fixes (a14c811): abbreviations in `data/place-abbreviations.json` (QC, CDO, GenSan, SJDM, Dasma, CamSur, CamNorte, NegOcc, NegOr; owner to check the list), two letters match only at a word start (planner and Places search), a city sits at the mean of its clinics' pins. prepare-data ships the gazetteer inside `facilities.json`. Chip fix 193daa0 (prefix and status as one text run). Lead is holding two owner items: auto-width Type segments ("Governm/ent" is in the prototype too) and the abbreviation list. Lead is auditing against the SOT checklist and an Apple HIG review; a task list will follow.
- **4 Nov 2026: step 6 (place pages) built** on `build/06-place`:
  - `src/pages/place/[id].astro` + `fil/place/[id].astro` (one page per place and language, plus alias ids with a canonical to the current id, Q6), `place/404` + `fil/place/404` (missing state, served by the nearest-404 rule). `src/lib/build-data.ts` reads the prepared list at build.
  - `src/islands/PlaceDetails.tsx` (1.8 KB gzip): Sakay copy-then-open (`src/lib/core/clipboard.ts`), distance only from a matched `near` via `/data/gazetteer.json` (Q4b), back link goes back in history to Home's route when the reader came from it. Details (hours, phone, region, accreditation date) formatted at build.
  - Stop motif and back label are CSS on `html[data-stop]`, set by the pre-paint script from `?stop=1–3`: no layout shift (CLS 0 in Chromium).
  - `care.ts` now has the place actions; commute, call and Sakay are README overrides of pack :406–408 (logged in copy-overrides.md).
  - Shared `.h2` and `.footnotes` moved to `ui.css` (page stylesheets aren't on every page).
  - Synthetic build: 4,208 pages in 5.0 s, whole build 9 s, largest process 360 MB, machine peak 6.51 GB; `dist/` 118 MB.
  - Visual check vs `Place.dc.html?id=PH-DOTS-00002&stop=2` at 390/1280 EN and 390 FIL: identical positions and heights.
- 4 Nov 2026: **lead approved step 6.** CSP: `blob:` may join `img-src` only if save-as-image needs it (never `data:`); revoke object URLs at once, keep the PNG in no cache or storage. File name: neutral `tbph-summary.png` (7.3 open item).
- **4 Nov 2026: step 7 (Check) built** on `build/07-check`:
  - `src/content/check.ts` (generated once from the prototype's objects, each string tied to its pack §4 line; [REVIEW] on questions, options, results and notes), `src/lib/check/flow.ts` (sequence, evaluate, notes, optionsFor, pickSingle, toggleMulti, after, before, cardRows), `src/lib/check/image.ts` (canvas card, `tbph-summary.png`, share on touch devices that can, else download; object URL revoked at once; no blob: needed in img-src), `src/lib/format-date.ts` (data-free; `dates.ts` re-exports it), `src/islands/CheckFlow.tsx` (owns `<main>`, always in-place switch), `src/styles/check.css` (print: card only).
  - Pages `src/pages/[check].astro` + `fil/[check].astro`: getStaticPaths returns nothing when `TBPH_CHECK=false` (Q9), so `/check` gets the 404 and check-links fails on any link to it.
  - Parity test lists `src/content` at run time (Vitest's module cache had kept an old `import.meta.glob` list).
  - Tests: unit decision tables (`tests/unit/check.test.ts`); e2e `tests/e2e/check.spec.ts` incl. the §4.5 privacy test, print, PNG download, share (Chromium), in-place switch, sticky Next above the tab bar.
  - Visual check vs `Check.dc.html` (intro, first question, urgent, result A) at 390/1280: identical.
- 4 Nov 2026: **lead approved step 7**; the lead is running an independent read-only check of `flow.ts` routing against pack §4.
- **5 Nov 2026: step 8 (Learn) built** on `build/08-learn`:
  - `src/content/learn.ts` (generated once from the prototype markup, each string tied to its pack §3 line; `*asterisks*` for italics as in the pack; L6 strings flagged REVIEW), `src/lib/learn.ts` (section blocks, claim ids per section, sources), `src/views/Learn.astro` (static), `src/scripts/learn.ts` (scroll-spy, back to top), `src/styles/learn.css`.
  - "By the numbers" from `data/claims.json` at build; 17 "More in the data" links to `/data#claim-…` (pending page). L5 "Check your symptoms" dropped when `TBPH_CHECK=false`.
  - D21: L5 buttons at the global 58/46px (prototype 52px).
  - `.inset-group` moved to `ui.css` (third case of a shared style in a page stylesheet; keep shared rules in ui.css).
  - Visual check vs `Learn.dc.html` at 390/1280 EN and 390 FIL: section positions identical (1280: +6px from L6 on, the D21 buttons); myth rows 1–3px shorter on phones.
- **5 Nov 2026: step 9 (Data) built** on `build/09-data`:
  - Charts: `src/lib/charts/primitives.ts` + `panels.ts` (pure; `buildPanels(d, lang, cw, wide, state, tx)`, dictionary param `tx` because d10 has a local `t`), `src/content/charts.ts` (212 strings + 20 titles + 7 templates, 45 tied to pack lines), one `DataCharts` island (`client:visible`, prerendered at 928px, re-laid out at the panel width via ResizeObserver, D13), SVG `<text>` labels (inline styles would break the CSP), ARIA tables (`.dtable--nN`).
  - Page frame: intro, "On this page", Methods, "TB in numbers" (44 claims, topic picker, `#claim-…` deep links that focus the row) in `src/views/Data.astro`, `src/scripts/data.ts`, `src/content/datapage.ts`. "Back to top" scrolls to `#top` (the charts intro) − 80px, as the prototype does.
  - Dot story (9d): beats prerendered in `Data.astro` from `src/content/dotstory.ts` (`dotStory`, pack §2 verbatim; `dotStage` for the island: legend, canvas text, per-beat canvas labels). `src/lib/dotstory.ts` is pure (counts, seeded scatter D14, layout, targets, trigger line); `storyData()` fails the build if the data's counts stop matching the copy's 724/179/37 or the Philippines isn't first in the SEA rates (Q11 tripwire). `src/islands/DotStory.tsx` (stage, legend, label) + `dotStage.ts` (canvas engine; colours from the tokens, re-read on a colour-scheme change, so the v7 dark values drop in). Stage sizes are CSS (`.story` in data.css), keyed on `html[lang]` for the tab-bar room. Beat 7 "Find TB care near you" is an override (pack "Find a TB-DOTS center"); "Check your symptoms" dropped with `TBPH_CHECK=false`.
  - Em dashes kept verbatim from the pack (V3, for the lead's list): `dotStory.b2`, `dotStory.b4_h2`, `charts.d13_2`.
  - Chart e2e tests now wait for the charts island to hydrate (`client:visible`, below the story) before clicking.
  - Visual check: panel heights match for 17 of 20 (d9/d12 1–2px, d20 8–21px). Dot story vs `Data.dc.html` at 1000/1280: every box identical; at 390 the stage is 449px vs 448 (CSS keeps the half pixel the prototype's JS rounds), steps ±1px. Canvas pixels per beat (EN/FIL, 390/1280): beat 1 identical, beat 6 1–3px, others differ only where coral became TB red (D14).
- **5 Nov 2026: step 10 (About + Install) built** on `build/10-about`:
  - `src/content/about.ts`, `src/content/install.ts` (prototype strings; the pack has none). Bracketed stand-ins are PLACEHOLDER. `about.privacyServices` is an empty `owner` string (Q5: self-hosted fonts, map tiles, the host), not shown until supplied; privacy rows 1–3 are the prototype's. `about.n1555_note` is the owner's V4 wording: new origin `decision` with refs `decision:ID` (a decision id such as `V4`; the parity test finds the string in quotes in that section of `docs/decisions.md`, never edited; ids, not line numbers, because the lead adds batches at the top), listed in copy-overrides.md; muted, no longer red. About's "Data last updated" follows the data like the footer.
  - `src/views/About.astro` + `about.css`; "Use TB PH like an app" is `.install-entry` (hidden when `data-standalone=true`). Helpful numbers: 44px `tel:` links with "Call {who}, {number}" names.
  - `src/views/Install.astro` + `install.css`: static steps; `src/scripts/install-order.js` runs inline right after the sections (hash added via `Astro.csp.insertScriptHash`) to put iPhone first on iOS and show the computer steps first on desktops, before paint. `src/scripts/pwa.ts` (every page, via BaseLayout) holds back `beforeinstallprompt`, sets `html[data-installable]`, exports `promptInstall()`; step 11 adds the service worker to it. `src/scripts/install.ts`: the button and the done/later status line. No Preact island needed (PLAN file tree updated).
  - Tab bar icon paths moved to `src/lib/nav.ts` (`TAB_ICONS`), shared by the header and Install's offline list. Parity reader now decodes `\uXXXX` escapes. check-links PENDING is empty; launch-check's manual Q5 line removed (the owner string is listed instead).
  - Tests: `tests/e2e/about.spec.ts` (sections, no blank number rows, exact `tel:` hrefs, 44px, V4 note, FIL, installed mode; Install platform order by user agent, one-tap install with a stand-in prompt, accepted/dismissed lines, installed mode).
  - Visual check vs `About.dc.html` / `Install.dc.html` at 1280/390 EN and 390 FIL: Install identical; About identical except the privacy group (3 rows until the owner's) and the 1555 row at 390 (+24px, the longer V4 note wraps).
- 5 Nov 2026: **lead approved steps 8–10.** Q5 reading stands (only the prototype's Google Fonts row becomes `about.privacyServices`); the lead's audit will check whether `about.privacy1` stays literally true once the Places map centres on the reader (tile requests reveal the area): don't change it, verdict to come. 1555 note muted until v7. Decision refs changed from line numbers to decision ids (17a173b, on `build/10-about`). The lead is finishing an audit of steps 1–10 (snapshot of 6f759ff); a task list will follow.
- **5 Nov 2026: step 11 (phone app) built** on `build/11-pwa`:
  - Manifest: `src/lib/manifest.ts` + endpoint `src/pages/manifest.webmanifest.ts` (prototype names and icons, production routes, shortcuts from `navKeys('shortcuts')` so Q9 drops Check, no `?source`). `CANVAS` there feeds the theme-color meta too; a unit test keeps it equal to `--canvas`. `<link rel="manifest">` in BaseLayout.
  - `src/scripts/pwa.ts` registers `/sw.js` on built sites (`import.meta.env.PROD`, secure context).
  - `src/sw.ts` on the Workbox 7.4 runtime (precaching, routing, strategies, core; dev dependencies, bundled). Pages: NetworkFirst 4 s, cache keys are the path alone (`savedPath`), then the precached copy, then the stand-in (`offlineStandIn`: place shell for `/place/{id}`, else the offline page, in the path's language). Precached files from the precache (Workbox revisions refresh them each release), other same-origin files SWR, other origins untouched. Runtime caches named by version and cleared on activate. skipWaiting + clientsClaim as in the prototype. Own `tsconfig.sw.json` (WebWorker types); `npm run check` runs both.
  - `scripts/build-sw.mjs` (runs after `astro build` in both build scripts): explicit list from `precachePages()` (`src/lib/offline.ts`) + `_astro/` minus the map files + favicon.svg, chevron, facilities.json, gazetteer.json; sha256 revisions (none for hashed `_astro` names); version = hash of the list; fails over 60 files / 3 MB; bundles with Rolldown (pinned 1.2.16, Astro's own). **workbox-build not used** (would bring Babel, Rollup, Terser just to list files); PLAN stack row updated.
  - Precache: 60 files, 1,108 KB (58 / 1,028 KB without Check). Exactly at the 60-file budget: the manifest and the PNG favicon were left out to fit.
  - Stand-ins: `/place` + `/fil/place` (`src/views/PlaceShell.astro`, island `src/islands/PlaceShell.tsx`: id from the address, aliases, same `PlaceDetails`, missing state shared with `place/404`, load error with Try again; title set to the place name); `/offline` + `/fil/offline` (`src/views/Offline.astro`, strings `src/content/offline.ts` from the prototype's sw.js, `meta.offlineTitle`). BaseLayout `standIn` prop: noindex, no canonical or alternates. 404 and offline share `.notice` in ui.css. Details rows now `src/lib/place-details.ts` (page and shell).
  - Cache keys: Workbox stores precached pages and data as `…?__WB_REVISION__=<hash>`; the privacy test allows exactly that and nothing else (PLAN §4.5 and step 11 row say so).
  - Tests: `tests/unit/pwa.test.ts`; `tests/e2e/pwa.spec.ts` in a new Playwright project `pwa` (Chromium, service workers allowed; the other projects ignore it).
  - Visual check: an unvisited place rendered by the shell offline vs its prerendered page (also offline) at 390/1280 EN and FIL: every box and page height identical; screenshots identical at 1280, at 390 50 colour values differ by ≤ 2/255 in the language toggle. Offline page laid out as the 404 (header and footer give the 911 line the prototype's bare page carried).
  - For step 12: sitemap leaves out `/offline` and the `/place` shells; `_headers` serves `sw.js` with `Cache-Control: no-cache`.
- 5 Nov 2026: **lead approved step 11** and all three deviations (Workbox runtime + Rolldown, the `__WB_REVISION__` exception, precache at 60). Keep the 60-file budget: if a later fix needs another chunk, ask the lead rather than trimming something users need offline. Q7 not chosen yet: build step 12 host-agnostic.
- **5 Nov 2026: step 12 (search, sharing, headers) built** on `build/12-seo`:
  - `SITE_URL` (bare https origin, validated in `src/lib/site.ts` `siteOrigin`, read in `astro.config.mjs`) sets `site`; default is the placeholder `https://tb-ph.example`. `TBPH_PRODUCTION=true` marks the production build: no noindex header, and the placeholder is refused.
  - BaseLayout: Open Graph (`og:type`, `og:site_name`, `og:url` = canonical, `og:title` = title, `og:description` = description, or Home's lede via `shareText` as the prototype has it, `og:image` 1200×630) and `twitter:card` on indexed pages only. Not swapped by the in-place language switch (previews read the shared address's HTML). No `og:image:alt` (no source text for it).
  - `src/pages/sitemap.xml.ts` + `robots.txt.ts` from `src/lib/site.ts`: routes (Q9 drops /check) and current place ids in both languages; 200 entries now (198 without Check).
  - `dist/_headers` from `src/lib/headers.ts` via `scripts/build-headers.mjs` (both build scripts): HSTS `max-age=31536000` (no includeSubDomains until the domain is known), `frame-ancestors 'none'`, Permissions-Policy, nosniff, Referrer-Policy, `X-Robots-Tag: noindex` unless production, `sw.js` no-cache. `scripts/serve-dist.mjs` applies it and won't serve `/_headers`, so all browser tests (the map and save-as-image included) run under it.
  - GitHub Pages (PLAN §3 Host row): a config change, not a rebuild; what's lost is listed there. Found on the way: the saved-choice redirect would loop on a host that serves the English root 404 at `/fil/…`; `prepaint.js` now skips addresses under `/fil` (test in shell.spec).
  - launch-check's domain line now says to build with SITE_URL.
  - Tests: `tests/unit/site.test.ts`; `tests/e2e/seo.spec.ts` (Chromium only, requests: every sitemap page 200 without redirect, canonical/hreflang/OG, one H1; robots; stand-ins and 404s noindex; manifest URLs; headers).
- 5 Nov 2026: **lead approved step 12** (og:image:alt is owner copy; includeSubDomains waits for Q7; no lastmod; the og:description em dash follows V3).
- **5 Nov 2026: step 13 (QA) in progress** on `build/13-qa` (cut from `build/12-seo`):
  - Own items done: `tests/e2e/qa.spec.ts` (harness matrix 9 pages × 320/390/768/1280 × EN/FIL, both engines; axe WCAG 2.2 AA on every page at 390/1280 + Home route, Places sheet, Check question, chart table), `tests/unit/contrast.test.ts`, `scripts/check-budgets.mjs` (in the build), `scripts/lighthouse.mjs` (npx lighthouse@13.5.0 in Playwright's Chromium via CHROME_PATH; pass pages as args on a busy machine; all 10 pages perf 99–100, others 100, LCP ≤ 1.81 s), serve-dist compresses like the host, Places CLS fix (count heading reserves width and a line), synthetic pass (4,222 pages, 11 s build, 496 MB max RSS, facilities 29.8 KB Brotli, precache 60 files 2.2 MB).
  - Lead's audit merged (6f5a77b): `docs/audit-2026-11-05-tasks.md` B1–B43 (+ L1–L10 later-step notes), `docs/audit-2026-11-05.md`, `docs/owner-queue.md` (O1–O28: don't act until the lead sends answers). Order: Critical, High, Medium, Low; check each still reproduces; commit by path with the task id; report a table (task → commit / not reproduced / blocked).
  - Done: B13 (4450874), B1 ba1b596, B2 a06c290, B3 1923825, B4 9ed7cf6, B5 a3e6054, B6+B37 51b4bf8 (also html scroll-padding-top 80px = top half of B10), B7 41e49a6, B8 e4617c0, B9 28212d7, B10+B14 697a51c, B11 d2461b1, B12 f75c5c3, B15 758ba8d, B16 a4d4190, B17 2c3da58, B18 3f7bf48, B19 377e4c5, B20 22d44d0, B21 0de570c, B23 4901524, B25 e0d5a15, B26 7791b5f (npm run test:no-check; project no-check), B27 062c315 (.github/workflows/ci.yml), B24 a6db511, B28 225a2ff, B29 ae6651f, B30 76963fd, B31 61350be (Safari double Enter kept as native), B32 eaf8393, B33 c635356, B34 6722d9d, B35 3e6bf78, B36 68730f0 (fixed tokens --map-popup-link/text), B38 5de1a95, B39 64f764e (textWidth() in primitives.ts; also d16's left axis label), B40 15b6ea9, B41 1ba73aa (check-links checks canonical/hreflang; headLinks() in site.ts), B42 3e9242d (projects iphone, pixel; @phone set in phone.spec.ts), B43 72f5831; B7 test fix b9d3539. B22 waits for v7. All other B tasks done.
  - For the report: B14's premise is off: the tab bar is 81px (two-line EN labels at 390), so the specced Next clearance is ~3px, not 14; offsets now follow the measured bar, calibrated to the specced 84/92px (offer the lead a true 14px as an option: moves Next and the footer 11px). Precache sits at exactly 60: B28 avoided a 61st file by using a tbph:announce event instead of a shared module; any new shared chunk needs the lead.
  - Em dashes: launch-check now lists every one by id (B25), replacing the hand-kept lists above.
  - Later-step notes done: L6 338f64c (Cache-Control; build-headers fails on an unhashed _astro file), L4 53f780e (privacy.spec), L10 e0f6c41 (offline promises in pwa.spec), L2 05bd9df (npm run build:worst-case; QA matrix picks up its pages), L3 75b1999 (IntersectionObserver gate: 240 → 0 off-screen beat reads). Lighthouse runner now owns its browser (f9b8692).
  - Final gate (5 Nov 2026): unit 2,167; check 0/0; build 208 pages, precache 60 / 1,131 KB, JS ≤ 31.1 KB (Data 49.7); chromium 346 passed; webkit 227 passed, 119 skipped (Chromium-only checks); pwa 10; iphone 5; pixel 5; test:no-check 3 (206 pages); Lighthouse after the audit: /, /places, place, /check, /learn all 99–100 and 100s, LCP ≤ 1.82 s; /data, /about, /install, /fil, /fil/places were stopped by the memory guard (the machine was busy), their pre-audit runs were 99–100 — rerun them when the machine is quiet.
  - Notes: the Check tab item overflows its li by 6px at 320px even at the default size (bold "Check symptoms"; wording is O3). Lighthouse on Install: 0.059 CLS from the one-tap install button appearing (by design). Screenshot comparison script for "nothing moves at rest": scratchpad `b2/shots.mjs` pattern (36 full-page shots, cmp).
- Node 22.23.4 installed through nvm for this folder only and pinned in `.nvmrc` (owner said yes via the Account Admin session, 30 Oct 2026). nvm's default alias (`16`) and the Homebrew/global Node were left unchanged, because the KitaMo builders use them. Don't change them.

## Next
1. **Steps back to back** (lead, 4 Nov 2026): each step on its own branch cut from the previous one, staged by path. At the end of each, send the lead a short report (commits, test results, guard peak line, deviations), then start the next one straight away. The lead messages if something needs fixing.
2. Stop and ask the lead only for: a genuinely open question; anything needing new copy, a new service or a pipeline run; failing tests I can't fix; a big change to the plan.
3. **v7 (V1–V3):** when the lead imports `design/v7/` and messages, read `design/v7/HANDOFF.md` › "v7", then in my own commit update PLAN.md (D2 dark mode, D6 em dashes, D14 dot red `#F26A72`, §7.3 conflicts and 1555, the launch-check list, the QA matrix in light and dark, design/v7 as a reference) and tell the lead if v7 changes anything bigger. Then: drop `theme.css`'s dark values into `tokens.css` (plus a dark `theme-color` meta), apply v7's wording for changed strings (step 2 has: the footer safety line, the Home and 404 titles), point their parity refs at v7, and log them in `docs/copy-overrides.md`. Any other em dash: list for the lead, don't reword. **Precache budget (B92):** the precache is at 60 of its 60 entries (PLAN §4.6, `scripts/build-sw.mjs`), so one more file in `dist/_astro` or one more precached page fails the build. If the v7 work (dark mode) adds one, raise it with the lead; don't change the budget.
4. **Step 14 built** on `build/14-release` (from `build/13-qa`; lead approved step 13 and gave rulings): B14 true 14px gap (95d6647; `--tabbar-h` fallback 70px, Next +14, spacer +22, scroll padding +38/+92); launch-check `--release` gate with keyed blockers and `--accept=` override (224a72d); `scripts/post-deploy-check.mjs` (53cac3c); `scripts/outside-links.mjs` inventory, `--fetch` needs the owner's OK (ac5d589); `docs/AUDIT-build.md` (verdict open until the lead's step-13 review findings are in) and `docs/HANDOVER.md` (9c475aa). Lighthouse complete: all 10 pages 99–100. Step 14 gate green. Lighthouse runner tip: one page per guarded job on a busy machine.
   - Lead's step 13 review (B44–B57, tasks doc end) and step 14 review (B58–B68) merged (567f92c, e75a59c). **All done (5 Nov 2026):** B44 0ef9d9e, B45 e5a4fdd (+ follow-up 544802d: the twin's address gets its hash back via replaceState after the place is restored; the gate found Q2a's shell test failing since B45), B46 95b2ea7, B47 5d886a4, B48 ee76967, B49 3ac6780, B50 04f344d, B51 b01fb5b, B52 6f5dba4 (B12 refit test didn't fail with animation reverted: told the lead), B53 d21fabe, B54 c763e1f, B55 d7115f5 (isNear() in lib/dotstory.ts), B56 4c4a06e, B57 a19747c, B58 9769065, B59–B62 f07f38e (launch-check: assess/parseArgs/applyAccept pure + tests/unit/launch-check.test.ts; reads dist/; `--accept` limited to ACCEPTABLE; no-headers key), B63 a25a851 (post-deploy-check exact headers per response, exit 3, unit-tested; the local "HSTS max-age=0 fails" run was a copy of dist/ with an edited _headers, served by a copy of serve-dist.mjs on port 4323 and checked against the real dist/: editing dist/_headers itself can't show it, since the check reads the same file the server sends), B64 fbd2519 (island props: 28 sources on 23 sites), B65 7e96798, B66 6b2ed03 + eada64a (Lighthouse `--desktop`; desktop /places CLS 0.116 fixed by a loading min-height with rows packed at the top; AUDIT-build ratings and per-SOT-rule appendix), B67 c0d6428, B68 2b4d21a + 1686faa (inline `tabbar-prepaint.js` after the bar, hash via Astro.csp in BaseLayout; FIL 81px bar at tablet widths had moved the footer 11px after first paint). Gate flake fix 8dfe088 (focus.spec waits for the Check result's own focus). Verdict 21cdba2.
   - **Final gate (5 Nov 2026, after B44–B68):** unit 2,194; chromium 365; webkit 246 + 119 skips; pwa 10; iphone 5; pixel 5; no-check 3. Reported to the lead.
   - **Lead's fix review (B69–B78)** merged (c3e3bcc, lead/owner-batch-3 @ 9053ef5). 19 of B44–B68 done as asked, 7 partly. Rulings: B66's loading min-height accepted; overlapping chart text is a defect even where the prototype has it; the privacy row can't be accepted. **All done (5 Nov 2026):** B69 b4d04e7 (hash back after load + refresh() and pageshow; shell.spec test failed at 147fba6 in both engines), B70 9db59bc (Cordillera then all within 50 ms; map sets data-moving; fails 3/3 without animate:false), B71 6d09751 (verdict names v7; dark mode Missing; Partial rows naming O-items; figures; B50 record), B72 403a06b (one-time wrangler setup checked against Cloudflare's docs; clean clone; only the build under lowmem-run; `npm run release-check`; WRANGLER_SEND_METRICS=false; previews public), B73 44e85a9 (privacy-row block, unacceptable; about.ts Sakay note), B74 88b6e57 (headers exact vs headersFile(true); check-pages; reviewer placeholder text; Manila date; readBuild; scripts/is-main.mjs realpath guard), B75 cba329d (checkSite() keeps findings after the stop; parseOrigin; outside-links GET failure and cause codes; serve-dist joins headers), B76 b325300 (waits, probes: aria-hidden with text, SVG text vertical, chartsSettled(); d3 monthly chart 2px taller for its month labels; marker test on synthetic passes; passWithNoTests false; correction to its commit message: text size runs in Chromium only, so "WebKit passed" covers QA, Data, Home and Places, not text size), B77 7018227 (outline-color: CanvasText), B78 9d3ee61 (axisSpacer drops labels within 4px; bullet value on its own line; probe flags overlapping labels; screenshots in `visual-check/b78/` (before) and `visual-check/b78-after/`, git-ignored: d6/d15/d17 × 320/390 × EN/FIL), gate record 9f836d6.
   - **Final gate (5 Nov 2026, at 9d3ee61):** unit 2,212; check 0/0; build 208 pages, precache 60 / 1,145 KB; JS ≤ 31.8 KB (Data 50.7); chromium 368; webkit 248 + 120 skips; pwa 10; iphone 5; pixel 5; test:no-check 3. Lighthouse /data rechecked (mobile 99, desktop 100); /fil/data SEO 92 (no FIL description, Q3). Guard peak 6.6 GB.
   - **AUDIT-build verdict:** BLOCKED for production until the domain (Q7: host decided), the open launch-check items and the v7 import (or the owner's call to launch on v6), with the risks stated.
   - **Lead's B69–B78 review** merged (f0203a1 @ 029b839, then 19e081d @ d082d9e with B85). Q7 answered 5 Nov 2026: Cloudflare Pages, TB Health-only account; domain open; lead's reading: owner runs HANDOVER's direct upload from a clean clone, test deploys on `*.pages.dev`. Rulings: d3's extra 2px accepted. **All done (5 Nov 2026):** B79 2167f23 (dated release folder + `[ "$PWD" = "$D" ]` guard, account check each release, WRANGLER_SEND_METRICS=false everywhere, ASTRO_TELEMETRY_DISABLED=1 in npm scripts: Astro's telemetry is opt-out and was on for this macOS user, so earlier builds sent it; Ctrl-C note; Q7 in PLAN/HANDOVER/AUDIT), B80 d5ed957, B81 5d3df69 (bullet rule uses the plain estimate; getComputedTextLength: EN needs ~246px, FIL 302-304px), B82 bcc4e76 (privacy-row when missing; placeholder regex; titles incl. PlaceShell, comments ignored; build.format pin; LAUNCH_CHECK_DIST for the exit-1 test), B83 9515572 (skip-link case; persisted pageshow; revert runs recorded; B87 rerun without the pageshow listener: all three cases fail in Chromium and WebKit, the stale link stays), B84 582a924 (outsideProblems awaits chartsSettled; #d1 width = max(240, .panel-measure); one-result query by buildDataset + filterPlaces), B85 119fb5c (scripts/check-node.mjs first in dev, the builds, check, launch-check, release-check and post-deploy-check, and from B87 also prepare-data and check-links; engines kept >=22.23.4 because @astrojs/preact 6.1.1 needs it, not 22.18), gate record fb05325.
   - **Final gate (5 Nov 2026, at 119fb5c):** unit 2,217; check 0/0; build 208 pages, precache 60 / 1,145 KB; JS ≤ 31.8 KB (Data 50.7); chromium 369; webkit 249 + 120 skips; pwa 10; iphone 5; pixel 5; test:no-check 3. Guard peak 6.6 GB.
   - The owner's preview dev server runs on port 4321 from the lead's scratch worktree; `.claude/launch.json` in this folder is the lead's (untracked): never commit it.
   - **Lead's B79–B85 review** merged (17f1556 @ 615bfcf): all seven done; B85's 22.23.4 floor accepted. **B86 9b1dfb3** (HANDOVER: `--branch=main` is the public launch; test copies = non-production builds on `--branch=test`, previews at `test.<project>.pages.dev`; no wrangler login: a Pages-only API token in the Keychain (`tbhealth-cloudflare`), read per wrangler command with `T=$(security …) &&`, `env -u` clears CLOUDFLARE_API_KEY/EMAIL and CF_*, `CLOUDFLARE_ACCOUNT_ID` pinned, metrics off; checked with stubs in zsh), **B87 0bb539a** (release-check empties LAUNCH_CHECK_DIST; check-node names 22.23.4 and runs in prepare-data and check-links; records).
   - **Final gate (5 Nov 2026, at 0bb539a):** unit 2,220; check 0/0; build 208 pages, precache 60 / 1,145 KB; chromium 369; webkit 249 + 120 skips; pwa 10; iphone 5; pixel 5; test:no-check 3.
   - **Lead's B86–B87 review** merged (3a99bf6 @ 9b25b9d). **B88 c2e3990** (every wrangler line: `( T=$(security …) && [ -n "$T" ] && CLOUDFLARE_API_TOKEN="$T" CLOUDFLARE_ACCOUNT_ID=… WRANGLER_SEND_METRICS=false WRANGLER_SEND_ERROR_REPORTS=false env -u … npx wrangler@4.151.3 … )`; warm-up, Account Resources, prompt, -U, clipboard, who can read it and -T "", account ID location, whoami before project create, `<subdomain>`; test copies with TBPH_PRODUCTION=; checked with stub env/npx/security in zsh 5.9 and bash 3.2 and a real Ctrl-C under expect), **B89 b941275** (check-node core version; comment; release-check test asserts it ran).
   - **Final gate (5 Nov 2026, at b941275):** unit 2,220; check 0/0; build identical to 0bb539a's; chromium 369; webkit 249 + 120 skips; pwa 10; iphone 5; pixel 5; no-check 3. Load average 4–11 from other work: five 30 s timeouts across the runs (traces: a 98 s page load, a 51 s axe run), each passed on rerun; no test failed twice.
   - B88–B89 reported to the lead (5 Nov 2026). The owner pushed builds 06–14 (the tips match) and fast-forwarded `main` to 359d6a5 the same day.
   - **CI waits on the owner's GitHub billing lock.** GitHub refused both CI runs (42047181969, 42049823367) before any step started: "your account is locked due to a billing issue". Not the code; the owner is clearing it. Never start CI or call GitHub myself.
   - **Lead's CI pre-flight (B90–B92)** merged (lead/owner-batch-3 @ b624717): a read-only Linux review, nothing run on Linux. **B90 c646884** (ci.yml: the dependency audit moved after the Check-off smoke test with `if: ${{ !cancelled() }}`, `--omit=dev` and npm's default level kept; PLAN's CI paragraph and D22 in the same order), **B91 273d368** (`runs-on: ubuntu-24.04`; checkout, setup-node and upload-artifact at @v7 with the same inputs; `persist-credentials: false`; header comment and D22: standard runners are free for a public repo, no Actions minutes), **B92** (this resume; AUDIT-build: CI evidence pending and why, the precache note). ci.yml and docs only, so no gate: the YAML parses with the `yaml` package in the new order, and no unit test reads ci.yml.
   - If the first real CI run fails in WebKit, read the tasks doc's "Watch on the first run" first (CSP-quirk patterns, overlay scrollbars, hover media, Alt+Tab, Tab loops, Linux font metrics, the slow apt mirror).
   - Next: report B90–B92 to the lead with the tip SHA, then wait. The owner fast-forwards `main` and starts CI once the billing lock clears; its result is step 14's CI evidence.
5. Step 4's owner demo instructions went to the lead (4 Nov 2026).
6. **Q7:** the host is decided (5 Nov 2026: Cloudflare Pages, in a TB Health-only account; HANDOVER's release path, a Keychain token per wrangler command, B86). The domain is with the owner. When it's chosen: `SITE_URL` for the launch build (with `TBPH_PRODUCTION=true`), and `includeSubDomains` for HSTS.
- Checkout: this checkout is mine and I own branch switching. The lead only edits `docs/decisions.md`, reviews with `git show`/`git diff`, and tells me before committing a decision by path on my current branch.
- Git hygiene: stage commits by path (`git add <files>`), never `git add -A` or `git add .`, so the lead's files don't get swept in.

## How to run things
- Every shell: `. ~/.nvm/nvm.sh && nvm use` (reads `.nvmrc`) before any node/npm command. Package manager is npm; leave the Homebrew pnpm alone.
- Fresh checkout: `npm ci` (the bundled npm 10.9.9 is fine for that). **Adding or updating packages: `npx -y npm@11.21.1 install …`** (pinned, so installs repeat exactly), because npm 10's installer crashes on this tree (`reading 'edgesOut'`). Pin exact versions.
- Scripts: `npm run build` (prepare-data + astro build + service worker + `_headers` + link crawl; env `SITE_URL`, `TBPH_PRODUCTION=true`, `TBPH_CHECK=false`), `npm run launch-check`, `npm run build:synthetic` (2,100 fake facilities, for scale only; rebuild normally afterwards), `npm run check` (astro check + the service worker's tsc), `npm test` (Vitest), `npm run test:e2e -- --project=chromium` (Playwright against `dist/`, build first; projects chromium, webkit, pwa), `npm run serve` (dist/ on http://127.0.0.1:4322).
- Heavy jobs (check, build, tests, Playwright, Lighthouse), one guarded job each, one Playwright project per job: `GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh bash -c '. ~/.nvm/nvm.sh && nvm use >/dev/null && npm run <script>'`. Keep the guard's `peak … GB` line as evidence for each step.
- View the prototype: `cd design/design_handoff_tb_ph/prototype && python3 -m http.server 8080` (it loads React and fonts from CDNs).

## Contacts
- **Lead: the "TB Health" desktop session** in `tb-health`, at `uds:/tmp/cc-socks/22329.sock` (4 Nov 2026). It leads the project and talks to the owner directly. Send it review results, questions, status, **pushes and owner questions** (from 4 Nov 2026), and take tasks from it. Batch questions into one message.
- **Account Admin:** only for Mac problems (pushes go through the lead from 4 Nov 2026). Its address was `uds:/tmp/cc-socks/19695.sock` on 4 Nov 2026 (`2530.sock` is stale).
- Socket addresses change when a session restarts, so reply to the `from` address of each session's latest message. These sessions don't show in `ListAgents`. Never send TB Health questions to KitaMo sessions.
- The gh account on this Mac has read access only, so pushes stay with the owner.
- This builder is full-time on TB Health (the owner retired its KitaMo session, 4 Nov 2026). The KitaMo rules in `CLAUDE.md` still apply.

## Open questions
- `docs/PLAN.md` §7.1. Q1–Q3 answered (Q2, Q3 on 4 Nov 2026, see `docs/decisions.md`). Open questions go through the TB Health lead, who asks the owner before the steps that need them:
  - Answered 4 Nov 2026: Q4, Q5, Q6, Q9, Q10, Q13, and V1–V5 (v7). See `docs/decisions.md`.
  - Open: Q7 host/domain (ask the lead before step 12), Q8 full facility list, Q11 WHO 2026 refresh, Q12 lapsed accreditations (D24 applies), the owner's Filipino descriptions (Q3) and About privacy rows (Q5).
  - Asked the lead (step 2 report): with `TBPH_CHECK=false`, should the /check page itself and in-content links to it (the 404's "Check symptoms" button, later Learn/Home) also go? The decision lists only nav, tab bar, shortcuts and sitemap, so they stay for now.
- The owner supplies the Filipino descriptions for About, Data, Install, Learn and Place later (Q3). They are `owner` strings, blocking in `launch-check`; I write none.
