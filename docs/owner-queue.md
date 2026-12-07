# Waiting on the owner

Kept by the TB Health lead. Updated 21 November 2026. Answer in chat in any order; each answer is recorded in `docs/decisions.md`. The O and C numbers point to `docs/audit-2026-11-05.md`, which gives the options and the reasons. What changed for the launch, and its test evidence, is in `docs/launch-2026-11-08.md`; step 15's checks and the per-page design review are in `docs/AUDIT-build.md` (its first section); the step 15 release is in `docs/release-2026-11-13.md`.

## Now

- **Step 15 is live** at https://tb-ph.pages.dev since 13 November, and you reported your phone check the same night: "check done, its great, even the night mode" (R4). If something from the device list in `docs/AUDIT-build.md` ("The device list (step 15)") shows up later, tell the lead: the phone, the browser or the installed app, and the page.

Step 15's defaults are settled: you kept them all on 14 November (V23).

**Design v3 and My care** (your 18 November drop; V24 to V29 in `docs/decisions.md`):
- **Decided (V30, "Yes, 16 then 17"):** step 16 builds the seven Learn figures (v9) and Design v2's shorter copy and motion; step 17 builds design v3. Design v2's themes and its TB lab data slot (Data2Care) aren't in. The L6 figure joins the clinical review's [review] list.
- **Decided (V31, "Yes, ship them"):** the planner's three shorter stop texts ship, still [REVIEW] for the clinical review.
- **Decided (V32, "No lungs on phones"):** Home's lungs show from 768px up only, so phones keep their speed.
- **Decided (V33, "Accept 99"):** Learn's display title stays, and Learn's phone score may be 99. It's the one exception to "unchanged or better". The lead reads it as covering Learn in Filipino (`/fil/learn`) too, the same page and title, which also reads 99.
- **Decided (V34, "Accept it"):** on tablets and desktop the lungs are Home's largest paint, at about 0.6 s instead of 0.4 s; desktop Lighthouse still scores 100.
- **Overnight, 21 November:** the Account Admin reported that you gave it your say on TB Health while you sleep. By 04:41 it had decided five open questions as the lead recommended, marked "overnight D1" to "D5" here. Each keeps things as they are, so no code changed for them. **You confirmed all five with your production yes on 22 Nov ("yes TB part B"), so they're V37 in `docs/decisions.md`.** Say if you'd change any of them later.
- **Decided overnight for you (D1): Data keeps design v3's display title, with its phone Lighthouse at 99,** as V33 allows for Learn. The title makes Data's largest paint 0.16 s later on phones (1.81 s instead of 1.65 s; "good" is under 2.5 s). The live site also reads 99 on the same Mac, though 15.7 recorded 100 there. The other choice was to keep Data's title at the old weight.
- **Done before production (the lead's call, 8f01e7b):** when the text is too large for the screen, the end of Home's Filipino headline ran onto the teal route, where red on teal can't be read.
  - The lead measured it in two cases. The first: the browser's default text size at 28 to 32px (normal is 16) on a page 320 to 360px wide. The second: the normal size on a page 160 to 200px wide. Browser zoom of about 200% on a 390px-wide phone would give the second, if that zoom narrows the page.
  - Now the decorative route and its stops go in those cases. Nothing changes at normal sizes.
  - Whether a phone's own zoom or text-size setting reaches either case isn't known yet. Your zoom check on the test copy (below) tells.
  - The test copy is now built from the same commit as production, so it has the fix (the morning package, 21 Nov).
- **Decided (V35, "Yes, fix it"), done before production (799eb04):** the hidden "Skip to content" link no longer peeks out at the top of the page with large text.
  - It was hidden at a fixed 64px above the page, and large text made it taller than that.
  - From a 28px default text size it showed in both languages at every width. In Filipino, where it wraps, it showed sooner: on a 320px phone from 26px, and on a page 220px wide or narrower already at the normal size.
  - Now it hides by its own height. At normal sizes nothing changes, and Tab still brings it up in the same place.
  - The test copy, built from the same commit as production, has it too.
- **Your phone check of the test copy, when it's up:** step 16's press (a button shrinks slightly while pressed) and the cross-fade between pages have been checked only in desktop browsers. Please try them on an iPhone and an Android phone, and once with Reduce Motion on, when nothing should move. Also switch language halfway down a page: the fade may show the top of the new page for a moment before it puts you back in your place. The same may happen with a link to a section of another page, such as the footer's Accessibility link. And in Safari with a keyboard (a Mac, or an iPad with a keyboard), press Tab and Shift+Tab quickly through Places: the highlighted item should stay on screen. Last, zoom in: in Safari tap aA and zoom to 200%, and on Android set text scaling to 200%. Then open the Filipino Home and tell the lead which of two things happens. Either the whole page gets narrower: the tab bar's last tab is cut off and the buttons wrap. Or only the text gets bigger. The first is the case the lead measured: on this copy, which has both fixes, the teal route and its stops should be gone, and no dark strip should show at the very top. The second wasn't measured; if it's that, the lead measures it after the release, and it holds nothing up. Either way the answer says whether the fixes reach phones.
- **Decided overnight for you (D2): Home's location note stays Design v2's short "Your location stays on your device." for this release,** and is looked at again with My care's privacy work. The note it replaced also said "We use your location only to sort places by distance." The location never leaves the device, and the About page's privacy section says what it's for. The other choice was the old line back on Home in both languages, given the Data Privacy Act's weight on saying why at the point of collection.
- **Decided overnight for you (D3): Check's three open items wait while Check is off (V15),** for when Check returns:
  - its progress bar in dark mode: design v3's darker top-of-page background leaves the bar's filled part at 2.97:1 on a 320px phone, just under the 3:1 guideline for graphics. The "Step 2 of 5" text right above it gives the same information (WCAG 1.4.11), and screen readers skip the bar. Reaching 3:1 would mean a brighter teal for it in dark mode, a design change. *Cleared by V38 (7 Dec 2026): with the calm colours the bar is 3.52:1 at worst, and the test holds it to 3:1 again;*
  - its Filipino page description (`meta.checkDescription`) still quotes two sentences of Check's old intro, which the drop's pack shortened. A shorter one would be new copy, yours to write or approve;
  - its new screens jump to the top at once, where the drop's prototype would scroll there smoothly: the build treats a new screen as a new page.
- **Decided overnight for you (D4): the drop's three stakeholder reference images stay out of the public repository:** they show other organisations' pages.
- **Before My care ships:** the privacy row (Q9) says "There are no accounts", and PLAN.md and CLAUDE.md say the site is static with no backend. Both change with My care.
- **My care, before phase B** (the build plan's section 10): decisions 1 to 6 block phase B (log-in method and its SMS budget, health worker verification, stage names, who enters medicines, privacy ownership, under-18s); decision 9 (when the handover happens, and who at Amazing Labs holds admin access). Decision 8 (complaints and reasons) and every [REVIEW] item go to the consulting doctor through you.

## Before a later release

- **The Linux check:** `scripts/linux-check.sh` (Docker on the Mac, HANDOVER's "Linux check on the Mac") has never run: the launch (R2) and step 15 went without it, on the default. **Decided overnight for you (D5): step 17 goes without it too.** The deploy uploads the Mac's own build, and Docker would hold the 8 GB Mac for about an hour on the deadline day. Still your call before the release after it; every other suite runs on the Mac.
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
  - Q12, the lapsed accreditations: answered 6 Dec 2026 (V39, "Yes, keep it"). Once a clinic's date has passed, its place page shows the passed-date note; launch-check still counts them, for information (1,621 of the 2,097 from 1 Jan);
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
