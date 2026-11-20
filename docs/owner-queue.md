# Waiting on the owner

Kept by the TB Health lead. Updated 20 November 2026. Answer in chat in any order; each answer is recorded in `docs/decisions.md`. The O and C numbers point to `docs/audit-2026-11-05.md`, which gives the options and the reasons. What changed for the launch, and its test evidence, is in `docs/launch-2026-11-08.md`; step 15's checks and the per-page design review are in `docs/AUDIT-build.md` (its first section); the step 15 release is in `docs/release-2026-11-13.md`.

## Now

- **Step 15 is live** at https://tb-ph.pages.dev since 13 November, and you reported your phone check the same night: "check done, its great, even the night mode" (R4). If something from the device list in `docs/AUDIT-build.md` ("The device list (step 15)") shows up later, tell the lead: the phone, the browser or the installed app, and the page.

Step 15's defaults are settled: you kept them all on 14 November (V23).

**Design v3 and My care** (your 18 November drop; V24 to V29 in `docs/decisions.md`):
- **Decided (V30, "Yes, 16 then 17"):** step 16 builds the seven Learn figures (v9) and Design v2's shorter copy and motion; step 17 builds design v3. Design v2's themes and its TB lab data slot (Data2Care) aren't in. The L6 figure joins the clinical review's [review] list.
- **Decided (V31, "Yes, ship them"):** the planner's three shorter stop texts ship, still [REVIEW] for the clinical review.
- **Decided (V32, "No lungs on phones"):** Home's lungs show from 768px up only, so phones keep their speed.
- **Decided (V33, "Accept 99"):** Learn's display title stays, and Learn's phone score may be 99. It's the one exception to "unchanged or better". The lead reads it as covering Learn in Filipino (`/fil/learn`) too, the same page and title, which also reads 99.
- **Decided (V34, "Accept it"):** on tablets and desktop the lungs are Home's largest paint, at about 0.6 s instead of 0.4 s; desktop Lighthouse still scores 100.
- **Data's large title, one question.** Like Learn's, Data's new title uses the display weight, and it makes Data's largest paint 0.16 s later on phones (1.81 s instead of 1.65 s; "good" is under 2.5 s). Data's phone score reads 99, and the live site also reads 99 on the same Mac the same day, so the score itself didn't move; but 15.7 recorded 100 there. V33 named Learn only. Accept it for Data too, or keep Data's title at the old weight?
- **Done before production (the lead's call, 8f01e7b):** when the text is too large for the screen, the end of Home's Filipino headline ran onto the teal route, where red on teal can't be read.
  - The lead measured it in two cases. The first: the browser's default text size at 28 to 32px (normal is 16) on a page 320 to 360px wide. The second: the normal size on a page 160 to 200px wide. Browser zoom of about 200% on a 390px-wide phone would give the second, if that zoom narrows the page.
  - Now the decorative route and its stops go in those cases. Nothing changes at normal sizes.
  - Whether a phone's own zoom or text-size setting reaches either case isn't known yet. Your zoom check on the test copy (below) tells.
  - The test copy (4eb6500) doesn't have the fix; production would.
- **The skip link at large text (on the live site too):** the hidden "Skip to content" link starts to show at the top of every page with a 26px default text size, in Filipino on a 320px phone. From 28px it shows in both languages at every phone width: a 2 to 8px sliver in English, and up to 56px in Filipino, where "nilalaman" shows. It's hidden at a fixed 64px above the page, and large text makes it taller than that. The fix is small: hide it by its own height. The lead offers to do it before production.
- **Your phone check of the test copy, when it's up:** step 16's press (a button shrinks slightly while pressed) and the cross-fade between pages have been checked only in desktop browsers. Please try them on an iPhone and an Android phone, and once with Reduce Motion on, when nothing should move. Also switch language halfway down a page: the fade may show the top of the new page for a moment before it puts you back in your place. The same may happen with a link to a section of another page, such as the footer's Accessibility link. And in Safari with a keyboard (a Mac, or an iPad with a keyboard), press Tab and Shift+Tab quickly through Places: the highlighted item should stay on screen. Last, zoom in: in Safari tap aA and zoom to 200%, and on Android set text scaling to 200%. Then open the Filipino Home and tell the lead which of two things happens. Either the whole page gets narrower: the tab bar's last tab is cut off and the buttons wrap. Or only the text gets bigger. The first is the case the lead measured, and on this copy, which comes before the large-text fix, the end of the headline would touch the teal route line. The second wasn't measured. Either way the answer says whether the fix reaches phones.
- **Check's progress bar in dark mode, for when Check returns.** Design v3's darker top-of-page background leaves the bar's filled part at 2.97:1 on a 320px phone, just under the 3:1 guideline for graphics. The lead accepted it: the "Step 2 of 5" text right above it gives the same information, so the bar isn't needed to understand the page (WCAG 1.4.11), and screen readers skip it. Check is off on the live site and the test copy. Say if you'd rather it reached 3:1. That would mean a brighter teal for it in dark mode, which is a design change.
- **Home's location note no longer says what the location is for.** Design v2's shorter note is "Your location stays on your device." The one it replaced also said "We use your location only to sort places by distance." The About page's privacy section still says what it's for. It's your design copy (V30), so say if Home should state the purpose again, given the Data Privacy Act's weight on telling people why at the point of collection.
- **Check's Filipino page description** (`meta.checkDescription`) still quotes two sentences of Check's old intro, which the drop's pack shortened. It ships unchanged, and Check is off on the live site. A shorter one would be new copy, so it's yours to write or approve.
- **Check's new screens jump to the top at once,** where the drop's prototype would scroll there smoothly: the build treats a new screen as a new page, not an in-page jump. Check is off on the live site; say if you want it smooth.
- **The reference images:** the drop's three stakeholder reference images show other organisations' pages, so they're kept out of the public repository. Say if they should go in.
- **Before My care ships:** the privacy row (Q9) says "There are no accounts", and PLAN.md and CLAUDE.md say the site is static with no backend. Both change with My care.
- **My care, before phase B** (the build plan's section 10): decisions 1 to 6 block phase B (log-in method and its SMS budget, health worker verification, stage names, who enters medicines, privacy ownership, under-18s); decision 9 (when the handover happens, and who at Amazing Labs holds admin access). Decision 8 (complaints and reasons) and every [REVIEW] item go to the consulting doctor through you.

## Before a later release

- **The Linux check?** `scripts/linux-check.sh` (Docker on the Mac, HANDOVER's "Linux check on the Mac") has never run: the launch (R2) and step 15 went without it, on the default. Your call before the next release; every other suite runs on the Mac.
- **The clinical review's strings:** 20 now, R3's 13 plus the L6 figure's 7 (V30), and three of the 13 are now Design v2's shorter stop texts (V31). R1 and R3 each accepted the 13 for one release, so the next release asks again unless the review is recorded first.

## Decided (in `docs/decisions.md`)

- **V23, 14 Nov ("Keep them all"):** step 15's defaults stay as they went live: the Filipino badge wraps at 320px, Call keeps the launch rule, the two small departures from v8, no GitHub Actions, the phone-feel calls, the map's pointer rule without a two-finger hint, and no spring on the Filters sheet.
- **R3, 13 Nov ("Yes, release"):** step 15 went live with the 13 strings that wait on the clinical review, as at the launch (`--accept=review`); the review itself stays open.
- **R4, 13 Nov ("I'll check them"):** you check step 15's device list on your phones, after the release. Done the same night: "check done, its great, even the night mode".

- **Q7, 7 Nov:** a public launch on a free `*.pages.dev` address, built without Check (`TBPH_CHECK=false`).
- **Q8, 7 Nov:** the full PhilHealth list, geocoded with Nominatim; the run and its 8 Nov corrections are in `docs/data-refresh-2026-11-07.md`.
- **Q5, Q3 and Q9, 8 Nov ("Approve all"):** the privacy row, the Filipino page descriptions and the wording without Check.
- **Q8, 8 Nov ("Approve the credit"):** the OpenStreetMap credit for the clinic positions, in every page's footer.
- **A2 and A3, 9 Nov:** About names Amazing Research Labs, without the partner hospitals ("Yes, drop it"), and the site launches without a contact email ("launch without one"): no Contact section, no "tell us at …".
- **R2, 9 Nov ("Yes, v6 defaults"):** the v6 design, no Linux check before launch, O2–O27 as they are, no alt text for the link-preview image.
- **R1, 8 Nov ("Yes, ship them"):** the 13 strings that wait on the clinical review ship with the launch (`--accept=review`); the review itself stays open.
- **A1, 8 Nov ("Yes, drop both"):** no "Our partners" or "Medical review" section on About at launch; About's description no longer mentions how the health content is reviewed.
- **Step 15:** V6 to V14, the fourth batch sent on 10 Nov (v8, dark mode, no em dashes, " | " titles, Learn L5, "Aksesibilidad", the claims' rounding, no glisse, the skills); V15 to V20, 11 Nov ("Use the defaults"); V21, 11 Nov (no GitHub Actions); V22, 11 Nov ("Yes, fix O9": one finger scrolls past the map).

## After the launch

- **Place search** (`src/lib/core/geo.ts`, reviewed three times on 8 Nov; see `docs/launch-2026-11-08.md`). Choices the lead made for you to confirm: in "<barangay>, <town>" the town after the comma wins a tie ("San Isidro, Tanauan" is Tanauan), which costs "<town>, <barangay>" written town-first ("Lubao, San Isidro" goes to San Isidro, Bohol); "…, Cebu" and "…, Iloilo" keep the cities; "Carmen, Cotabato" is Carmen, North Cotabato; "Rizal, Palawan" is the town Rizal (Marcos). Still open: island groups ("…, Luzon"); a city typed without "City" with its province ("Zamboanga, Zamboanga del Sur", "Tacloban, Leyte"), which needs city-to-province data; spellings the list doesn't hold ("General Trias" for "Gen. Trias", "Abra de Ilog" for "Abra del Ilog"); "M.M." for Metro Manila; namesake towns still tie by label order. O1's hint asking for a city or province would help.
- **Data on phones (on the live site since the launch):** the charts first draw in their wide form and switch to the phone form when the first chart scrolls into view, so the page grows by about 5,300px at 390px. Lighthouse doesn't count it, because it happens below the first screen. Whether a reader sees text jump while scrolling hasn't been checked; a later step can check it and draw the phone form first.
- **Phones:** 30 clinics list only numbers that can't be dialled and 60 only a local number without its area code (row numbers in `docs/data-refresh-2026-11-07.md`). Partners could confirm them.
- **The clinic list:**
  - who refreshes it each month, and the oldest list date you'll accept (launch-check shows the current date);
  - Q12, the lapsed accreditations: 85 at the launch, 91 on 12 Nov, with 1,530 more ending by 31 Dec (launch-check counts them; D24 applies until you decide);
  - pipeline fixes before the next run: look up city groups with their province, read "Sta."/"Sto.", reject generic address text, and stop on a pin far from its province's other clinics.
- **The sample fixture** (`data/tb-dots-facilities-SAMPLE.json`, the browser tests' 93 rows) carries the clinics' email column on 92 rows. Dropping it is a repository clean-up for your OK.
- **Filipino review (V20):** the dot story's screen-reader label for beat 4 (`src/content/dotstory.ts`) calls the died dots "itim" (black), but in dark mode they're near-white.
- **From the per-page design review (step 15.7, both Low; details in `docs/AUDIT-build.md`):**
  - the "Offers this" chip on Places and Place rows is the solid teal of the main button, while the other chips are outlined, so a status looks like an action on every row: an outlined chip would match the others;
  - in dark mode the map tiles stay light (V7), so a bright map sits in a dark page: Apple's guidelines suggest darkening such images slightly, which would change V7.
- **Still open from earlier:**
  - O11: four symptom-check cases for the clinical review, and whether the summary card should list risk factors such as HIV (RA 10173), when Check returns;
  - the copy overrides in `docs/copy-overrides.md`;
  - C4–C11 with the content owner;
  - Q11 (the WHO 2026 report);
  - O12: the reuse terms for the WHO data and the PhilHealth list;
  - O2, O3, O5's hover half, O18, O24, O27 and O28 (step 15 fixed O4, O5's pressed half and O9), and the device checks in the audit report (a real iPhone and Android phone, VoiceOver, TalkBack, a Safari keyboard pass);
  - the Sakay.ph deep links stay [VERIFY]; the site copies the address and opens sakay.ph instead.
