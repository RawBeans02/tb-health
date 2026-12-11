# TB Health — owner decisions

Decisions the owner made, recorded by the TB Health lead. Question numbers refer to `docs/PLAN.md` §7.1. A decision counts only once the owner has given it; recommendations and defaults in PLAN.md are not decisions until they're listed here (or, for §7.2 defaults, until the owner overrides them).

The lead keeps this file. The Jr. Builder reads it and doesn't edit it.

## 8 December 2026 (owner, in Acc Admin's chat, relayed to the lead)

### MC39. My care takes the calm colours now, as V1.4.0
- **The question** (Acc Admin's card, 8 Dec 2026, about 19:10): "My care's test version still shows the pilot's older colours (the new calm colours are live on the website). What should your boss see in My care tomorrow?", with the answers "Keep pilot's look (Recommended)" and "Calm colours in My care".
  - The card described the first as "No My care release the day before the rehearsals; he sees the calm colours on the website."
  - It described the second as "A V1.4.0 the JR builds tonight. If it isn't proved and approved by 10:00 tomorrow, the pilot's look stays anyway."
- **The owner's answer:** "Calm colours in My care".
- **The owner's words before it** (8 Dec 2026, 14:55, in the owner's design chat, pasted to the lead): "they should follow the design and onboarding we created, as well as the new colors and the map".
- **What it decides:**
  - My care takes the calm palette now, in V1.4.0, built on V1.2.0. That covers every page, for patients and health workers, on phones and desktops, in light and dark, in English and Filipino.
  - Colours only. The words, the layout, the behaviour, the data, the Worker and the database stay as V1.2.0 has them.
  - The colours are the public site's:
    - the calm palette (V38), brought in from the site's colours branch;
    - the browser bar's `#FFFFFF` and `#161618` (V41's DES1, recorded on the website's line on 7 Dec 2026).
- **Lead's notes** (the build's questions, answered 8 Dec 2026, 22:15, and checked against the build's final report on 9 Dec 2026, 01:40):
  - Page titles take `--title` (V38, Q10). The sheets take calm's sheet fill. The QR code stays dark on white.
  - In dark mode, two controls take V17's fill, `--ink` with `--surface` text:
    - a selected segment;
    - My patients' chosen filter.
    - Calm's ink fill is 1.50:1 against the card, under 3:1 for a state. V38 names segments. The filter is a chip that holds one choice at a time, so it follows the same rule, though calm's own rule leaves the chip on the ink fill. The owner can drop the chip's part.
  - TB red stays for errors, the urgent line under How I feel after a flagged symptom, and 911.
    - As calm's own My care rules have it, TB red also stays on a day with a missed dose and its key, on the "Needs a check-in" status, and on the reason under it.
    - The other way, a neutral ring for a missed day, is the owner's choice after the showing.
  - **Contrast:** every pair that passed at V1.2.0 still passes, in light and dark. The old shortfalls stay, none of them new:
    - in dark mode, on the opened patient's row (wide screens):
      - TB red text is 4.15:1 (3.96:1 at V1.2.0), under 4.5:1;
      - the week's teal dots are 2.40:1 (2.23:1 at V1.2.0), under 3:1.
    - The opened patient's row tint is about 1.2:1 against the list in light and 1.4:1 in dark. The open record beside it also shows which patient is chosen.
    - Clearing those needs a design choice, for the owner after the showing.
    - Some decorative marks, which no project test holds to 3:1, take calm's values, as on the website: the undrawn track, a bar's fill against its track in dark, and the weight trend's earlier bars.
- **What it doesn't decide:**
  - My Care V3 and its build (MC33, MC34);
  - the release. The alpha is redeployed only on the owner's yes, as every release is.

### What this changes in earlier records
- **MC36:** its note that the alpha keeps today's colours until V3 is released there no longer holds. The alpha's My care takes calm in V1.4.0.
- **V38:** its note that the browser bar keeps design v3's colours is replaced on My care by V41's values, as on the website.

## 7 December 2026 (owner, in chat with the lead)

### MC38. The design chat's answers of 7 December, for My care (V42)
- **The question and the answer** are V42's, in the website's `docs/decisions.md` on `main`: the owner's "Yes, take them" (7 Dec 2026, by 16:45).
- **What V42 decides for My care,** on made-up records only (MC29):
  - The testers play the patients, each with a made-up number (PIL1). Their own numbers go on a paper list that the clinic lead keeps, never in the repository or a chat, and the list is destroyed after the report.
  - Each test patient shares with one health worker and a fixed backup (PIL2).
  - The pilot's report counts failed saves, entries and corrections, as V42 defines them (PIL6).
  - The health worker's line on removing a note changes before real records, not in V1.2.0 (PIL7). V42 has its English, which replaces MC20's. The Filipino waits for the reviewer.
  - The test accounts for 13 to 15 Dec are two patients and two health workers, with made-up numbers (HO4). The owner creates them.
  - The chatbot stays outside My care and the pilot.
- **The lead's note on MC37's D2:** the hold covers any "Treatment completed" in force, whoever set it. Since MC26, only a health worker can set it.
- **What it doesn't decide:** E1, which waits on the doctor (MC37), or any release.

### MC37. The pilot's part 2 goes in: D2, D3 and D4
- **The question** (the lead, 7 Dec 2026, after 14:56): "Add the pilot's three small changes (part 2) to V1.2.0?", with the answers "Yes, add them" and "Skip them". V1.2.0 is the pilot's release.
  - The message with it described the changes: only the health worker can mark "Treatment completed", and a patient can't undo it; the emergency line also shows beside How I feel and Questions, and on the error and offline screens; each medicine and visit shows who added it.
  - It also said the work takes the builder about a day, which leaves the clinic map less time.
- **The answer:** "Yes, add them" (by 15:03, from `date`).
- **What it decides,** as the lead recommended (the batch specs' decisions 1 to 3):
  - **D2: a patient can't move off a "Treatment completed" that a health worker set.**
    - `postStage` refuses a patient's change while the stage in effect today is `done`, with a 409 and a new code.
    - My care hides "Update my stage" at `done`.
    - The line shows in the stage sheet, under the four stages a patient can choose, and at `done` in place of "Update my stage": "Your health worker records when your treatment is completed."
  - **D3: the emergency line repeats** beside How I feel and Questions, on My care's failed view and on the offline page. It doesn't go in the sheets.
    - It's the existing `safety` line, so there are no new words. Its wording stays C7's, which waits for the doctor.
  - **D4: each medicine and visit says who added it.**
    - In My care: "Added by you" and "Added by your health worker".
    - In My patients: "Added by the patient" and "Added by a health worker".
    - "Marked by the patient" isn't added.
- **The words:** the English lines are the lead's drafts from the batch specs, approved with the changes. The owner can change any of them. The Filipino is the lead's draft, FIL-REVIEW until a native speaker signs off:
  - "Ang health worker mo ang nagtatala kapag tapos na ang gamutan mo."
  - "Ikaw ang nagdagdag" and "Ang health worker mo ang nagdagdag";
  - "Ang pasyente ang nagdagdag" and "Isang health worker ang nagdagdag".
- **What it doesn't decide:**
  - E1 (the specs' decision 4), which waits on the doctor;
  - the release, which waits for the owner's yes, as every release does.

## 5 December 2026 (owner, in chat with the lead)

### V38. The calm colours replace the live palette, on the public site and in My care
- **Where it comes from:** a package from the owner's design chat, which he sent to the lead on 5 Dec 2026 with no words of his own: a builder's brief, the design's `theme.css` with a new `calm` theme in light and dark, and a preview.
- **The question** (the lead, 5 Dec 2026): "Should the calm colours cover both the website and My care?", with the answers "Yes, both" and "Website only". The lead recommended both.
- **His answer:** "Yes, both" (5 Dec 2026, by 09:52).
- **What the package's brief says:**
  - the palette is the `calm` blocks of the design's `theme.css` of 5 Dec 2026, light and dark. In light: the page `#F5F5F7`, cards `#FFFFFF`, text and page titles `#1D1D1F`, buttons and links teal `#0F6B68`, teal text `#0B5552`, the wordmark's "TB" teal, "you are here" blue `#0A6CD6`, and TB red `#C42032` only for errors, illness figures and 911;
  - only colours change: every page, its sections and their order, the graphs, the layout, the words and the motion stay as they are;
  - the app icon, the share image and the manifest's colours stay as they are for now;
  - text needs 4.5:1 or more and controls 3:1 or more, in light and dark;
  - the owner sees the result before any push or deploy.
- **Lead's notes:**
  - **Dark mode stays** (V7), with calm's dark values, and the rules of V16 and V17 apply to them:
    - the dark primary hover takes the nearest shade of calm's `#208A86` that gives white text 4.5:1 and stays lighter than the resting teal: `#188480`, 4.52:1. Calm's own gives 4.17:1 (V16);
    - selected segments and the current language take a light fill (`#F5F5F7`) with text in the card's colour, since calm's ink fill `#3A3A3C` is 1.5:1 against the card (V17);
    - V18 stands, and V19's accepted values are measured again.
  - **Figures need 3:1 too.** The Data page's grey dots are `#8E8E93` in calm, 2.99:1 against the page. They take `#8D8D92`, 3.03:1, the smallest step that passes.
  - **No copy of the old palette on the live site.** The package keeps one as `data-theme="v1"` for the design's review switch, which doesn't ship (V25), so nothing could switch to it. The old values stay in the history; the owner can ask for a copy.
  - The urgent screen and the summary image keep their own colours (V7).
  - **When:** its own batch. The lead first set it for after the pilot's freeze. Then the owner gave the Jr. Builder to TB Health ("to finish everything we planned, you can have jr builder", 5 Dec 2026) and, asked what it should work on first, chose "Colours and fixes" (5 Dec 2026, by 19:45). So it starts before the freeze, right after the pilot's small fixes, and the pilot's work comes first whenever both are waiting. The owner sees it in light and dark, in English and Filipino, before any release, and a release waits for the owner's yes.
  - **My care** takes the same palette in its own build, keeping V3's status colours for its labels (MC36, on My care's branch).
  - **The build's questions, answered by the lead** (6 Dec 2026, 04:39; recorded 7 Dec), each under the rules above:
    - Learn's "Myth" label, on phones, takes Secondary, like the wide layout's column heading for the same word, since TB red is for errors, illness figures and 911. "Fact" stays teal, and the words carry the meaning.
    - Learn's figures (L1 to L4 and L9, and L3's label for the red day) stay TB red: they show the illness.
    - The light control edge takes `#838388`: 3.00:1 on the separator, and 3.61:1 at worst on the header's glass. Calm's `#86868B` is 2.89:1 on the separator. The chevron keeps calm's `#86868B`.
    - `--rule` takes calm's values, `#D1D1D6` and dark `#38383A`.
    - The browser bar (`--chrome` and the theme-color metas) keeps design v3's colours for now, as the package keeps the manifest's colours. Whether it takes calm's is the owner's choice, asked with the screens.
    - The urgent screen's 911 hover keeps `#F1F3F4`. The map's popups take calm's light ink and teal text, and stay light in dark mode (V7).
    - V19's accepted values, measured again: the dot story's died and fell-ill dots in dark are 2.99:1 apart (2.50:1 before) and stay accepted; d2's "Missed" label now passes in dark, at 4.56:1.
    - The tests carry calm's values as literals, citing V38. The manifest keeps `#F1F3F4`, which no longer equals the page's colour.

### What this changes in earlier records
- **V25 (the live palette stays):** replaced by V38. Its rule that the review themes and the header's switch don't ship stands.
- **Q10 (Check's question titles in TB red):** page titles, Check's question titles among them, take the page-title colour (`--title`), which the package gives every page title.
- **The owner queue's D3, its first item (Check's progress bar at 2.97:1 in dark):** cleared. With the calm colours, the bar's teal is 3.52:1 at worst in dark, and the atmosphere test holds it to 3:1 again.

### MC36. My care takes the calm colours too
- **Where it comes from:** a package from the owner's design chat, sent to the lead on 5 Dec 2026 with no words from the owner: a `calm` palette for the public site, light and dark, "so the site matches the My Care app".
- **The question** (the lead, 5 Dec 2026): "Should the calm colours cover both the website and My care?", with the answers "Yes, both" and "Website only". The lead recommended both.
- **The owner's answer:** "Yes, both" (5 Dec 2026, by 09:52).
- **What it means:** My care's colours are the calm palette's, light and dark, from the colour file it shares with the public site (`src/styles/tokens.css`), not the colours in V3's `app.css`.
- **The owner's words on the status labels** (5 Dec 2026, 15:40, in the chat that finished batch 19, answering its note that V3's status labels sit outside calm's three main colours): "keep the status labels, they're fine". So My care keeps V3's status colours (green, amber, red and blue, each on a pale ground) for its labels, checked for contrast on calm's page and cards.
- **Lead's notes:**
  - V3's layout, sizes, header bands, icon tiles and pills still come from its design files (MC31, MC34);
  - page titles are near-black, and TB red is kept for errors, urgent health concerns and 911;
  - dark mode stays (V7), with calm's dark values and the public site's adjustments under the rules of V16 and V17;
  - the alpha keeps today's colours until V3 is released there (MC33), so the public site and the alpha's My care differ until then.
- **The public site** takes calm in its own batch, recorded on its own branch (V38). It starts before the pilot's freeze, right after the pilot's small fixes (the owner's "Colours and fixes", 5 Dec 2026).

### What this changes in earlier records
- **MC35:** My care takes calm's colours instead of `app.css`'s. The public site's colours, which MC35 left waiting, are answered: calm.
- **MC31:** for colour, its tokens give way to calm's; its layout and look stay.
- **V25 (the live palette stays):** replaced, for My care as for the public site.

## 4 December 2026, later (owner, in chat with the lead)

### MC33. My Care V3 is built after the pilot's freeze
- **The question** (the lead, 4 Dec 2026, closing the My Care V3 intake of that day): "When should V3 building start?", with the answers "After the freeze" and "Alongside the pilot".
- **What the lead recommended,** in the intake and in the message with the question: after the freeze, on its own branch, with nothing of V3 on the pilot's alpha until the owner says.
- **His answer:** "After the freeze" (4 Dec 2026, by 22:24).
- **What it means:**
  - V3 building starts once the pilot's build is frozen, about Wed 9 Dec, as the pilot plan of 4 Dec sets it;
  - V3 is built on its own branch;
  - nothing of V3 reaches the pilot's alpha until the owner says.
- **What it doesn't decide:**
  - the intake's other calls: colours and dark mode, which spec governs My care, the demo clinic's name, the name and logo, and notifications. MC34 answers the spec, and MC35 the colours for My care;
  - the build order after E1 and E2;
  - when, and on which site, anyone outside the build sees V3.

### MC34. Step 2 is the build spec for My Care V3
- **The question** (the lead, 4 Dec 2026, at 22:32): "Is Step 2 the build spec for My Care V3, with the old README kept for the public site?", with the answers "Yes, Step 2" and "Discuss first".
- **What the lead said with it:**
  - a yes doesn't cancel earlier decisions in one go. Each one V3 reverses, such as not keeping a log of patients' own changes, comes to the owner by name in the brief;
  - a yes means a line in the project's CLAUDE.md, so the builder follows Step 2.
- **His answer:** "Yes, Step 2" (4 Dec 2026, by 22:38).
- **What it means, with the handoff's own rules** (its section 2 and the last line of its section 3):
  - for My Care V3, Step 2, the handoff's specification, says what to build. It is the source of truth;
  - the handoff's design files (`design/html/` with `app.css`) give the exact words, layout, colours and sizes. Nothing is inferred from the pictures or the films;
  - the handoff's section 4 adds the owner's decisions after 3 December (MC30 to MC32). Where the handoff and Step 2 differ on a requirement, Step 2 wins;
  - the design README (`design/design_handoff_tb_ph/README.md`) stays the build spec for the public site;
  - where any part of the V3 handoff (Step 2, the design files or the handoff itself) goes against an earlier decision in this file, an owner-approved line, or `docs/MY-CARE-PLAN.md`, the earlier one holds until the owner decides that point by name. The lead's briefs name each one.
- **What it doesn't decide:**
  - colours and dark mode (MC31 against V25 and V7). MC35 answers the colours for My care;
  - whose record it is (the gap analysis's decision 5). Step 2 leaves the official record source to the facility and the privacy officer;
  - the demo clinic's name, the name and logo, and notifications;
  - whether, when and in what form any of the handoff's files go into the repository.

### MC35. V3's colours: My care takes them; the public site waits
- **The question** (the lead, 4 Dec 2026, at 22:44): "In the V3 build, should V3's colours cover My care only, leaving the public site's as they are?", with the answers "My care only" and "Whole site too". The lead recommended My care only.
- **His answers:** "Whole site too" (by 22:54), then, before the lead had replied: "but before change the website lets discuss first with my agent" (by 22:55).
- **The lead's reading,** given to the owner to correct: both answers give My care V3's colours, so that part is decided. The public site's colours wait until he has discussed them with his agent.
- **What it means:**
  - in the V3 build, My care takes V3's colours from the handoff's `app.css`;
  - the public site keeps today's colours (V25) until the owner says otherwise. His answer leans to the whole site;
  - dark mode stays (V7), with dark values worked out from V3's colours and checked for contrast;
  - the live site and the pilot's alpha keep today's colours until V3 is released there, which waits for the owner (MC33).
- **What it doesn't decide:** the public site's colours; whether the public pages take any more of V3's look (V24 holds, MC34); the app's name and logo.

### What these change in earlier records
- **MC31's palette, against V25:** MC35 answers it for My care. The public site keeps V25 until the owner says.
- **The V3 handoff's section 6, step 4,** ends each batch with "the push by exact commit, then the alpha redeploy". For V3's batches, the alpha redeploy waits until the owner says (MC33). A push of the V3 branch still needs his own yes, as before.
- **The pilot plan's freeze stands,** and the pilot of 15 December runs version 1 on made-up records (MC29).
- **The project's CLAUDE.md** names the design README as the build spec (MC34). It gets a line for My Care V3 on V3's branch, after the freeze.

## 4 December 2026 (owner, in the My Care V3 handoff sent to the lead)

**Where these come from:** the My Care V3 handoff, its section 4 ("Decided since Step 2"), which the owner sent to the lead on 4 Dec 2026 with no words of his own. The handoff says it was written by "the owner's design and video chat" and that section 4 is "what the owner decided after 3 December". The entries below quote the handoff, not the owner. "My Care V3" is this handoff; "Design v3" (V24) is the public site's design of 18 November, a different thing.

### MC30. Health workers get a phone app beside the desk
- **The handoff** (section 4, item 1): "Health workers get a phone app, H01 to H09, beside the desk portal (W01 to W08). The same rules hold on both."
- **The rules it lists for both:**
  - each task has one owner and closes only with a verified outcome;
  - an action recorded is not an outcome;
  - the queue comes from fixed rules, with no score and no AI;
  - replies use approved templates, and a person sends each one;
  - nothing on it changes a medicine, an amount or a plan.

### MC31. The look of My Care V3
- **The handoff** (section 4, item 2): "The look keeps V2's minimal layout and adds the V3 look the partners chose."
- **V2's layout:** a white ground, one large title, one main card, list rows and a floating tab bar.
- **The V3 look:** teal header bands, icon tiles and status pills.
- **Words:** each phone screen carries about half the words of the first V3 draft.
- **Font and tokens:** Atkinson Hyperlegible Next (already self-hosted on the site, from `@fontsource/atkinson-hyperlegible-next` 5.3.0; V3 also uses weights 600 and 800, which the site doesn't load yet). The tokens are in the handoff's `design/html/app.css`.

### MC32. The films' iPhone is presentation only
- **The handoff** (section 4, item 3): "The films show an iPhone-style phone. That is presentation only. Step 2's 'Android first' for the app stands."

### What these change in earlier records
- **V25 (the live palette stays):** V3's tokens are Step 2's (primary `#0F6B68`, deep `#084D4A`, canvas `#F5F8F7`, ink `#142C31`). The live palette is `--teal` `#1E6B70`, `--teal-deep` `#175458`, `--ink` `#14212B` and `--canvas` `#F1F3F4`. **MC35:** My care takes V3's colours in the V3 build. The public site keeps V25 until the owner says.
- **V7 (dark mode ships):** V3's `app.css` has light values only. Under MC34, V7 holds: My care keeps dark mode, with dark values derived from V3's and checked for contrast, unless the owner says otherwise.
- **The project's CLAUDE.md** names `design/design_handoff_tb_ph/README.md` as the build spec, and the V3 handoff names its Step 2 file as the source of truth for V3. MC34 ("Yes, Step 2") answers it: Step 2 for My Care V3, the README for the public site.

## 4 December 2026 (owner, in chat with the lead)

### MC29. The pilot of 15 December runs on made-up records
- **The question** (the lead, 4 Dec 2026, with the pilot plan of that day): "Accept the plan's direction (made-up records from the 15th, real records from a date you set later), or discuss it first?"
- **His answer:** "Yes, that direction" (4 Dec 2026, by 15:53).
- **What it means:**
  - from Tue 15 Dec 2026 the pilot runs on the alpha, with made-up records only, alongside the clinic's real routine;
  - real records start on a date the owner sets, once a production environment exists and the gates are green;
  - the gates now decide when real records start, not what runs on the 15th.
- **What it doesn't decide:** who sets up production and by when (the pilot plan's row 1, its other parts), and every other open item.

### What this changes in earlier records
- **The fallback of his brief of 2 December** (made-up data on the alpha if any gate isn't green on Mon 14 Dec) becomes the plan for the 15th.

## 3 December 2026 (owner, written to the lead)

**Where these come from:** the owner's brief after an outside critical review of My care (3 Dec 2026). He confirmed in chat that they stand as written ("Yes, all six stand", 4 Dec 2026). The wording is his brief's, shortened. They're numbered 1 to 8 in his brief, and he refers to them by those numbers.

### MC21. Positioning (his decision 1)
- **What My care is:** a treatment continuity and care coordination platform, not a tracking app.
- **Docs:** `docs/PLAN.md` and `docs/MY-CARE-PLAN.md` say so when next touched.

### MC22. No outcome claims (his decision 2)
- No page, string, film or document says or implies that My care improves adherence or treatment success. It may say what the app does.

### MC23. Beside DOH, not instead of it (his decision 3)
- **ITIS stays the official record.**
- **No assumed interface:** nothing is built that assumes a DOH interface exists.
- **Exchanges:** any exchange with ITIS or Care TB waits for DOH's written authorization.

### MC24. No clinical number in code (his decision 4)
- **Settings, not constants:** every time limit, threshold, list of urgent complaints and rule number is a named setting, with a version and the name of the person who approved it.
- **Unset means blocked:** a clinical setting that is still unset blocks its feature for real records.

### MC25. No fixed treatment length (his decision 5)
- Nothing may assume six months.
- The schedule follows the care plan a health worker enters.

### MC26. Completion is the clinic's to record (his decision 6)
- A patient's marks never produce "treatment complete" anywhere.
- Only a health worker records it.

### MC27. Rules before models (his decision 7)
- **Ranking and flags:** any list that ranks or flags patients is worked out by fixed rules, and shows its reasons in words.
- **The study's model** stays out of My care until it is validated. If it ever comes in, its output goes to health workers only, never to patients.

### MC28. Two more gates for the first real record (his decision 8)
- **Added to the eight gates** of his brief of 2 December:
  - **gate 9, usability:** a test on made-up records with the pilot clinic's health workers and with a few people like the patients, older people and people who read little among them. What stops them gets fixed;
  - **gate 10, rehearsal:** the clinic has run the urgent path with made-up reports, three times: in clinic hours, after hours, and with the first health worker away. Every clinic day from 15 December has a named health worker and a backup.
- **Gate 1, privacy,** now includes the privacy officer's privacy impact assessment.
- **Gate 3, clinical,** now also covers how long a flagged complaint may wait, who may close it, and what the patient reads while waiting and after hours.

### What these change in earlier records
- **MC26 narrows the build plan's decision 4,** taken with its recommended default (V36), under which a patient may change their own stage (MY-CARE-PLAN 13.16, C19). Under MC26 a patient can't set "Treatment completed".
- **MC25 goes against two provisional defaults:**
  - treatment progress counted against a planned 6 months (C16);
  - the stage names "Treatment: first 2 months" and "Treatment: months 3 to 6" (decision 3, C6).

  Both already wait for the doctor. MC25 adds that they can't assume a length.
- **MC24 applies to the check-in rule's numbers:** two missed days in seven, and a flag counted for three days (section 4, C4, C8 and C10), and to the two flagged complaints (decision 8). They are [REVIEW] constants in the code today, and they become versioned settings.

## 2 December 2026 (owner, in chat with the lead)

### MC20. Correcting an entry: Remove, with a confirmation
- **"Yes, use them"** (2 Dec 2026, before 23:59:14): the owner approved the lead's five lines for correcting an entry, the part of review TB-R13 that MC17 left for later.
- **What he approved, in the lead's words:**
  - A patient removes their own visits, results and unanswered questions with the row's "Remove" (the design's own line), after a confirmation sheet, and enters them again with the list's Add button. No PIN is asked.
  - A removed entry leaves every view, the patient's and their health workers', and stays in Download my data (MY-CARE-PLAN 3.1).
  - A health worker removes their own notes the same way. Check-ins and answers stay with the DPO.
- **The rest of each sheet reuses lines:** Remove and Cancel, and W2 on a failure.
- **The language:** the English is the owner's. The Filipino is the lead's draft, for the Filipino review (FIL-REVIEW), and the English carries REVIEW as before.
- **W77, the patient's sheet title:** "Remove this from your record?" / "Alisin ito sa iyong record?"
- **W78, the sheet's text, under the entry:** "Your health workers won't see it either. It can't be undone, but Download my data still includes it." / "Hindi na rin ito makikita ng iyong mga health worker. Hindi na ito maibabalik, pero kasama pa rin ito kapag ida-download mo ang iyong data."
- **W79, after W78:** "If something in it was wrong, add it again with the right details." / "Kung may mali rito, idagdag itong muli nang may tamang detalye."
- **W80, a health worker's sheet title, for their own note:** "Remove this note?" / "Alisin ang talang ito?"
- **W81, its text:** "The patient won't see it any more. It can't be undone." / "Hindi na ito makikita ng pasyente. Hindi na ito maibabalik."

## 1 December 2026 (owner, in chat with the lead)

The owner's picks on the last open items of the pre-alpha review of ca11f82 (1 Dec 2026, about 00:46). There were two rounds of questions with the English shown, and each pick was the lead's recommended option. The English is the owner's. The Filipino is the lead's draft, for the Filipino review (FIL-REVIEW), and the English carries REVIEW as before.

### MC12. On the alpha, a PIN reset by code is refused
- **Review TB-R2:** on the alpha, a PIN reset by code is refused for any account that already has a PIN, as it already is for the admin. Every finished sign-up has one. The refusal is the answer a wrong code gets (T20).
- **A tester who forgets their PIN:** the admin erases the account (`erase`) and adds the number again (`allow`), and the tester signs up again.
- Production's PIN reset stays as 5.3 describes.

### MC13. A locked-out number can always get its log-in code
- **Review TB-R5** ("Yes, always"): from a number's third lockout, a log-in needs a code (T24). The daily cap on codes no longer stops that code.
- **How:** a log-in code goes only to a number with an account whose log-in needs one now. It doesn't count toward the daily cap, and each number keeps its limit of 3 log-in codes an hour.
- This replaces the lead's earlier call t24-1. Text-message costs stay bounded: a number reaches the code step only through 15 wrong PINs under the per-client limit (MC11).
- **The lead's correction (11 Dec 2026):** the last line's bound holds per number, not across numbers. Each number gets at most 3 log-in codes an hour, and MY-CARE-PLAN 5.4 and T24 state the bound as built (c2d7bee). A limit across numbers is the owner's choice before text messages go live. The alpha sends none.

### MC14. Download my data asks for the PIN
- **Review TB-R17:** the download asks for the PIN, as deleting the account does, and a wrong PIN counts toward the lockout.
- **W72, the download sheet's text:** "Enter your PIN to download your data." / "Ilagay ang iyong PIN para i-download ang iyong data."
- **W73, the download sheet's note:** "The file stays on this phone or computer after you log out. If other people use it, delete the file when you're done." / "Mananatili ang file sa phone o computer na ito kahit mag-log out ka. Kung may ibang gumagamit nito, burahin ang file kapag tapos ka na."
- **The rest of the sheet:** its title and button are W63's. The PIN field, a wrong PIN (W70) and the other answers are as in the delete sheet.

### MC15. The verification note refuses numbers written in groups
- **Review TB-R20:** a health worker's verification note refuses five or more digits with only spaces, dots, dashes, slashes or brackets between them, in any script. A date in the note is written with its month in words.

### MC16. A share keeps an unused account only while its health worker isn't suspended
- **Review TB-R1:** the inactive-account rule passes over an unused patient's account only for a live share whose health worker isn't suspended. The DPO confirms the rule with EQ2 (decision 5).
- **W65, revised** (`account.dataInactive`): "If you don't use My care for {months} months, your account and record are deleted, unless you share your record with a health worker." / "Kapag hindi mo ginamit ang Aking gamutan nang {months} buwan, buburahin ang iyong account at record, maliban kung ibinabahagi mo ang iyong record sa isang health worker."

### MC17. "Log out everywhere" on the account page
- **Review TB-R13:** the account page gets "Log out everywhere". It asks for the PIN and ends every session of the account (`POST /auth/logout-all`).
- **Not yet:** correcting an entry by retract and re-enter comes before the live site, with its wording in the owner's next wording batch.
- **Since:** that wording is MC20 (2 Dec 2026), and correcting an entry is built (3 Dec 2026).
- **W74, the button, also the sheet's confirm button:** "Log out everywhere" / "Mag-log out sa lahat ng device"
- **W75, the sheet's title:** "Log out everywhere?" / "Mag-log out sa lahat ng device?"
- **W76, the sheet's text:** "This logs you out on every phone and computer, this one too. Enter your PIN to confirm." / "Ila-log out ka nito sa bawat phone at computer, pati na sa isang ito. Ilagay ang iyong PIN para kumpirmahin."
- **The other answers:** a wrong PIN shows W70. A lock, a code needed, offline and unavailable reuse MC1's lines.

### MC18. Past a record limit, the usual save line
- **Review TB-R6's limits:** 20 live medicines, and 20 medicines added and 20 How-I-feel saves a day. Past one, the page keeps W1's line, with no line of its own.

### MC19. The Worker keeps its own error lines
- **Review TB-R16:** Workers Logs keep the Worker's own one-line errors, with invocation logs off. Each line is a route, an error code and a request id: never a phone number, PIN, code or health data (T10).
- **Once confirmed:** this applies once Cloudflare's documentation confirms that setting keeps request details out.
- **What it adds:** a failing per-client limit or a full daily code cap then shows in the logs.
- **Not confirmed (2 Dec 2026):** Cloudflare's documentation says turning invocation logs off drops each request's own log. It doesn't say a kept line carries no request details. So Workers Logs stay off, as before, and the configs are unchanged. What to do instead goes back to the owner (RUNBOOK 11).

## 28 November 2026, later (owner)

### MC11. A per-client limit on My care's public auth routes: the binding, 60 a minute
- **The binding, not a rule** (the owner's pick of the two, 28 Nov 2026), for review TB-R4: Cloudflare's Workers rate-limit binding, declared in the Worker's config (`scripts/care-config.mjs`) and checked in the router, rather than a rate-limiting rule set in the Cloudflare dashboard.
- **60 requests a minute per connecting address** ("60 a minute", 28 Nov 2026, before 22:07:20), for the alpha, on the five public auth routes: codes, sign-up, log-in, PIN reset and the admin's first PIN. Cloudflare counts approximately and per location, and advises against keying on addresses because many phones share one, so a lower number would refuse testers on one Wi-Fi or mobile network. Production sets its own number at the handover (MY-CARE-PLAN 9.3).
- **Over the limit:** 429 `rate_limited` with `Retry-After: 60`. The pages show W30's line for an answer they don't know ("isn't available right now"); a line of its own would be new copy, for the owner.
- **As built since batch 19 (the lead's note, 11 Dec 2026):** an IPv6 address counts by its /64 and an IPv4-mapped one as its IPv4 address, so the addresses of one /64 share one count (G1-2, 35d5aaa; MY-CARE-PLAN 5.4).

## 28 November 2026 (owner, in chat with the lead)

### MC10. A deleted health worker's name stays on what they wrote, and the delete sheet says so
- **The owner's answer to review TB-R19** ("keep the name on notes", 28 Nov 2026, before 20:15:45): when a health worker deletes their account, their name stays where a patient's record shows it. That's on check-ins, answers, and the visit notes they wrote (`consultations.seen_by`). Nothing is cleared, so nothing in the code changes: `worker/db/erase.ts` keeps the name, and `tests/unit/care/erase.test.ts` holds it.
- **The DPO** may revisit it with the retention periods (decision 5).
- **W68 says so** ("Yes, add it", 28 Nov 2026, before 20:47:53). The owner approved the lead's draft, which adds "with your name" to MC9's line. The English is the owner's. The Filipino is the lead's draft, for the Filipino review (FIL-REVIEW), and the English carries REVIEW as before. The lead builds it next.
- **W68, the delete sheet's body for a health worker** (`account.deleteWorker`): "This deletes your account and your log-in, and ends your patients' sharing with you. What you wrote in their records stays there, with your name. It can't be undone." / "Mabubura ang iyong account at log-in, at titigil ang pagbabahagi sa iyo ng iyong mga pasyente. Mananatili sa kanilang record ang mga isinulat mo, kasama ang iyong pangalan. Hindi na ito maibabalik."

## 24 November 2026 (owner, in chat with the lead)

### MC9. Phase E's lines: the account page's data section
- **The owner approved the lead's ten drafts for phase E** ("Yes, use them", 24 Nov 2026, before 00:49:40). The English is the owner's. The Filipino is the lead's draft, for the Filipino review (FIL-REVIEW), and the English carries REVIEW as before. The lead builds phase E and records this entry.
- **W62, the account page's data section heading** (`account.dataH`): "Your data" / "Ang iyong data"
- **W63, the download button, on the page and in the delete sheet** (`account.dataDownload`): "Download my data" / "I-download ang aking data"
- **W64, the delete button, also the delete sheet's confirm button** (`account.dataDelete`): "Delete my account" / "Burahin ang aking account"
- **W65, patients only: the inactive-account rule, {months} from src/lib/care/limits.ts (24 until the DPO sets the period, decision 5)** (`account.dataInactive`): "If you don't use My care for {months} months, your account and record are deleted." / "Kapag hindi mo ginamit ang Aking gamutan nang {months} buwan, buburahin ang iyong account at record."
- **W66, the delete sheet's title** (`account.deleteH`): "Delete your account?" / "Burahin ang iyong account?"
- **W67, the delete sheet's body for a patient** (`account.deletePatient`): "This deletes your record and your log-in, and stops all sharing with health workers. It can't be undone." / "Mabubura ang iyong record at log-in, at titigil ang lahat ng pagbabahagi sa mga health worker. Hindi na ito maibabalik."
- **W68, the delete sheet's body for a health worker** (`account.deleteWorker`): "This deletes your account and your log-in, and ends your patients' sharing with you. What you wrote in their records stays there. It can't be undone." / "Mabubura ang iyong account at log-in, at titigil ang pagbabahagi sa iyo ng iyong mga pasyente. Mananatili sa kanilang record ang mga isinulat mo. Hindi na ito maibabalik."
- **W69, in the delete sheet: the download offered first (T15)** (`account.deleteFirst`): "Download your data first if you want to keep a copy." / "I-download muna ang iyong data kung gusto mong magtabi ng kopya."
- **W70, a wrong PIN in the delete sheet (401 invalid_pin)** (`account.ePinWrong`): "That PIN is wrong. Please try again." / "Mali ang PIN. Pakisubukan ulit."
- **W71, after the deletion, on the signed-out page** (`account.deleted`): "Your account is deleted." / "Nabura na ang iyong account."
- **Where:** the account page's signed-in view, below Log out: the heading, the download button, W65 for patients, and the delete button, which opens a sheet with W66 to W69, the PIN field (the design's own label and note) and Cancel (My care's). Wrong PIN shows W70; a lock, a code needed, offline and unavailable reuse MC1's lines. W71 shows once the account is gone.
- **W65 is the only notice before an unused account is deleted:** there's no text message (the phase E plan, EQ2). A patient with a live share isn't deleted for not using the app (the lead's call, in EQ2 for the owner).

## 23 November 2026 (owner, in chat with the lead)

### MC8. Phase D's lines: My patients, sharing and the scanner
- **The owner approved the lead's eight drafts for phase D** ("Yes, use them", 23 Nov 2026, before 18:38:10). The English is the owner's, except W35's, which stays the design's. The Filipino is the lead's draft, for the Filipino review (FIL-REVIEW), and the English carries REVIEW as before. The Jr. Builder records this entry at the lead's request, the same one-off exception as MC1 to MC7; any change comes as a new entry.
- **W35, the description of `/fil/care/patients`** (`careMeta.patientsDescription`): the English stays the design's, "For health workers: the patients who shared their TB care record with you." The Filipino: "Para sa mga health worker: ang mga pasyenteng nagbahagi sa iyo ng record ng kanilang gamutan sa TB."
- **W36, a health worker not verified yet, or suspended** (`myPatients.notAllowed`): "Your account can't see patients right now. Ask the person who invited you." / "Hindi makikita ng account mo ang mga pasyente sa ngayon. Itanong ito sa nag-imbita sa iyo."
- **W43, a question that already has an answer (409)** (`myPatients.eAnswered`): "This question already has an answer." / "May sagot na ang tanong na ito."
- **W46, the check before sharing, above the health worker's name and facility** (`myCare.shareAsk`): "Share your record with this health worker?" / "Ibahagi ang iyong record sa health worker na ito?"
- **W46, its confirm button** (`myCare.shareConfirm`): "Share" / "Ibahagi".
- **W51, under the patient's sharing code** (`myCare.codeOnce`): "It works once, for 10 minutes." / "Isang beses lang ito magagamit, sa loob ng 10 minuto."
- **W53, a scanned QR that isn't ours** (`myPatients.eNotCode`): "That isn't a TB PH code." / "Hindi ito TB PH code."
- **W54, the camera refused or missing, or the decoder failing** (`myPatients.eCamera`): "The camera isn't available. Type the patient's code instead." / "Hindi magamit ang camera. I-type na lang ang code ng pasyente."
- **W59, the health worker's code note** (`myPatients.codeNote`): "Patients type this code to share their record with you." / "Ita-type ng pasyente ang code na ito para ibahagi ang kanilang record sa iyo." It replaces the design's line (`Doctor.dc.html` codeNote), because patients can't scan in My care. The health worker's card shows no QR for patients to scan.

### MC7. A privacy note for the test version
- **The owner approved the lead's draft for W33's test version** ("Yes, use it", 23 Nov 2026, before 14:59:28). The English is the owner's; the Filipino is the lead's draft, for the Filipino review (FIL-REVIEW). The Jr. Builder records this entry at the lead's request, the same one-off exception as MC1 to MC6; any change comes as a new entry.
- **The note (`account.privacyNote`):** "This is the test version of My care. It holds test data only, never real patient information. A full privacy notice comes before real patients can use it." / "Ito ang pansubok na bersyon ng Aking gamutan. Pansubok na datos lang ang laman nito, hindi totoong impormasyon ng pasyente. Magkakaroon ng buong privacy notice bago ito magamit ng totoong mga pasyente."
- **Where:** what sign-up's privacy link opens, on alpha pages only (where the test banner shows). The public site's About page doesn't change. Production still needs the real privacy notice (W33) and the final consent wording (W34), both with the DPO (decision 5).

### MC6. The consent tick shows a draft marker in the test version
- **The owner decided W34's open question** ("Yes, mark it draft", 23 Nov 2026, before 14:58:16). In the test version the consent tick keeps the design's current consent text and shows a visible draft marker. The marker's Filipino is the lead's draft, for the Filipino review (FIL-REVIEW; the reviewer may prefer "Borador"). The Jr. Builder records this entry at the lead's request, the same one-off exception as MC1 to MC5; any change comes as a new entry.
- **The marker (`account.consentDraft`):** "Draft" / "Draft".
- **Only in the alpha,** as with the test banner. Production keeps refusing to start without the final consent wording, as the plan says. W34's final wording stays the owner's, waiting for the DPO (decision 5).

### MC5. The alpha's test-code hint
- **The owner approved the lead's draft** ("Yes, use it", 23 Nov 2026, before 14:56:47). The English is the owner's; the Filipino is the lead's draft, for the Filipino review (FIL-REVIEW). The Jr. Builder records this entry at the lead's request, the same one-off exception as MC1 to MC4; any change comes as a new entry.
- **W17, the test-code hint (`account.testCode`):** "This is a test version, so no text message is sent. Enter the test code you were given." / "Pansubok na bersyon ito, kaya walang ipapadalang text message. Ilagay ang test code na ibinigay sa iyo."
- **Only in the alpha,** as with the test banner: production never shows it.

### MC4. My care's line for an account that can't open it, and the 18 or older tick
- **The owner approved the lead's drafts** ("Yes, use them", 23 Nov 2026, before 14:55:59). The English is the owner's; the Filipino is the lead's draft, for the Filipino review (FIL-REVIEW). The Jr. Builder records this entry at the lead's request, the same one-off exception as MC1 to MC3; any change comes as a new entry.
- **W4, an account that can't open My care** (`myCare.wrongRole`): "My care can't open for this account." / "Hindi mabubuksan ang Aking gamutan gamit ang account na ito."
- **W16, the 18 or older tick's label** (`account.adult`): "I am 18 or older." / "Ako ay 18 taong gulang o pataas."
- **W16, the error when the tick is missing** (`account.eAdult`): "My care is for adults for now. Tick the box if you're 18 or older." / "Para sa mga nasa hustong gulang muna ang Aking gamutan. Lagyan ng tsek ang kahon kung 18 taong gulang o pataas ka."
- **W16's place:** the tick comes after the consent tick, just above Create account.

### MC3. The Filipino descriptions of My care's two pages
- **The owner asked the lead to draft them** ("Yes, draft them", 23 Nov 2026, before 14:53:48). The English stays the design's (`MyCare.dc.html`, `Account.dc.html`). The Filipino is the lead's draft, matched to outLede's and segNew's wording, for the Filipino review (FIL-REVIEW). The Jr. Builder records this entry at the lead's request, the same one-off exception as MC1 and MC2; any change comes as a new entry.
- **W8, My care's description (`careMeta.careDescription`):** "Itala ang iyong mga konsultasyon, gamot at resulta sa TB, at ibahagi ang mga ito sa iyong health worker."
- **W28, the account page's description (`careMeta.accountDescription`):** "Gumawa ng TB PH account para nasa iisang lugar ang iyong gamutan sa TB."

### MC2. My care's offline page, the patient role and the account page's title; three Filipino respellings
- **The owner approved three more of the lead's drafts** ("Yes, use them", 23 Nov 2026, before 14:49:14). The Filipino is the lead's draft, for the Filipino review (FIL-REVIEW). The Jr. Builder records this entry at the lead's request, the same one-off exception as MC1; any change to these strings comes as a new entry.
- **W15, My care's offline page:** "You're offline. My care needs the internet to show your record." / "Wala kang koneksiyon. Kailangan ng internet para maipakita ng Aking gamutan ang iyong record." The page splits it at the first full stop: its heading is the site's offline heading (`offline.h1`, "You're offline." / "Wala kang koneksiyon."), and its line (`myCare.offline`) is "My care needs the internet to show your record." / "Kailangan ng internet para maipakita ng Aking gamutan ang iyong record."
- **W18, the patient role (`account.rPatient`):** the design's own rShortP words, "Patient" / "Pasyente".
- **W28, the account page's title (`careMeta.accountTitle`):** "Your account | TB PH" / "Ang iyong account | TB PH". Its description stays as it is; its Filipino is still the owner's to give.
- **Three of MC1's Filipino drafts are replaced,** to match the site's spelling "koneksiyon" and its existing "Wala kang koneksiyon." for "You're offline.". MC1 stays as it was. W2 (`myCare.eMark`): "Hindi ito natuloy. Tingnan ang koneksiyon mo at subukan ulit." W29 (`account.eLogout`): "Hindi ka na-log out. Tingnan ang koneksiyon mo at subukan ulit." W30 offline (`account.eOffline`): "Wala kang koneksiyon. Tingnan ang internet mo at subukan ulit."

### MC1. My care's error lines (the owner's English; the lead's Filipino draft)
- **The owner approved the English of the lead's drafts for 16 of My care's owner slots** (the plan's W1, W2, W5 to W7, W19 to W27, W29 and W30). The lead asked whether to use them, and the owner answered "Yes, use them" on 23 Nov 2026 (before 14:13:14). The Filipino is the lead's draft, matched to the account page's register, for the Filipino review (FIL-REVIEW). The Jr. Builder records this entry at the lead's request, a one-off exception to this file's rule; any change to these strings, the Filipino review's included, comes as a new entry.
- **W1, a save that fails in a sheet** (`myCare.eSave`): "It didn't save. What you typed is still here, so please try again." / "Hindi ito na-save. Nandito pa rin ang inilagay mo, kaya pakisubukan ulit."
- **W2, Mark or Undo failing on the network** (`myCare.eMark`): "That didn't go through. Check your connection and try again." / "Hindi ito natuloy. Tingnan ang koneksyon mo at subukan ulit."
- **W5, text too long** (`myCare.eTooLong`): "That's too long. Please keep it to {max} characters." / "Masyadong mahaba. Hanggang {max} na character lang ang puwede."
- **W6, the household numbers** (`myCare.eHomeRange`): "Enter a whole number, 40 or less." / "Maglagay ng buong numero, 40 o mas mababa."
- **W7, a weight with more than one decimal** (`myCare.eKgDecimals`): "Use at most one decimal, like 52.5." / "Hanggang isang decimal lang, gaya ng 52.5."
- **W19, a wrong number or PIN** (`account.eLogin`): "That number and PIN don't match. Please try again." / "Hindi magkatugma ang numero at PIN. Pakisubukan ulit."
- **W20, a locked number** (`account.eLocked`): "Too many wrong tries. Try again in {minutes} minutes." / "Masyadong maraming maling subok. Subukan ulit pagkalipas ng {minutes} minuto."
- **W20, for 1 minute** (`account.eLocked1`): "Too many wrong tries. Try again in 1 minute." / "Masyadong maraming maling subok. Subukan ulit pagkalipas ng {minutes} minuto."
- **W21, a log-in that needs a code** (`account.eCodeNeeded`): "To keep your account safe, you need a code to log in this time. It comes by text message to your phone." / "Para manatiling ligtas ang account mo, kailangan mo ng code para makapag-log in ngayon. Ite-text ito sa phone mo."
- **W22, wrong PIN tries since the last log-in** (`account.wrongTries`): "There were {n} wrong PIN tries since you last logged in." / "May {n} maling subok sa PIN mula noong huli kang nag-log in."
- **W22, for 1 try** (`account.wrongTries1`): "There was 1 wrong PIN try since you last logged in." / "May {n} maling subok sa PIN mula noong huli kang nag-log in."
- **W23, a wrong or expired code** (`account.eCodeInvalid`): "That code is wrong or has expired. Ask for a new one." / "Mali o expired na ang code na ito. Humingi ng bagong code."
- **W24, a number that already has an account** (`account.ePhoneTaken`): "This number already has an account. Log in instead." / "May account na ang numerong ito. Mag-log in na lang."
- **W25, a PIN too easy to guess** (`account.ePinCommon`): "This PIN is too easy to guess. Please choose another." / "Masyadong madaling hulaan ang PIN na ito. Pakipili ng iba."
- **W26, an invitation code that is refused** (`account.eInvite`): "This invitation code doesn't work. Check it with the person who invited you." / "Hindi gumagana ang invitation code na ito. Itanong ito sa nag-imbita sa iyo."
- **W27, a name too long or that the API refuses** (`account.eNameInvalid`): "Please enter your name, up to {max} characters." / "Pakilagay ang pangalan mo, hanggang {max} na character."
- **W29, a log-out that fails** (`account.eLogout`): "Couldn't log you out. Check your connection and try again." / "Hindi ka na-log out. Tingnan ang koneksyon mo at subukan ulit."
- **W30, for 503 paused, 503 unavailable and 500** (`account.eUnavailable`): "My care isn't available right now. Please try again later." / "Hindi magamit ang Aking gamutan ngayon. Pakisubukan ulit mamaya."
- **W30, for a network failure** (`account.eOffline`): "You're offline. Check your connection and try again." / "Offline ka. Tingnan ang koneksyon mo at subukan ulit."
- **Placeholders:** {max} is the field's limit; {minutes} comes from Retry-After, rounded up; {n} is the number of wrong tries. The English for 1 has its own line (W20, W22); the Filipino has one form, with 1 filled in.
- **W21:** the log-in's code step reuses the design's otp, resend and resent strings.

## 22 November 2026 (owner, in the Account Admin's chat)

### R5. The design v3 release ships the strings that wait on the clinical review (release key [review])
- **The owner accepts the release check's [review] key for the steps 16 and 17 release.** 20 strings ship before their clinical review:
  - `care.stopTitle_xray`, `care.stopTitle_test` and `care.stopTitle_meds`;
  - `care.stopText_xray`, `care.stopText_test` and `care.stopText_meds` (V31);
  - 14 Learn strings, L6's figure among them (V30).
- **The yes:** the owner typed "yes TB part B" in the Account Admin's chat at about 22:38 on 22 Nov 2026. Part B, as it was put to him, was production with `--accept=review`, including the five overnight calls (V37).
- **What follows:** the release ran `npm run release-check -- --accept=review`, and the gate accepted [review] only (`docs/release-2026-11-22.md`). Like R1 and R3, this covers one release; a later release asks again.
- **Still open:** the clinical review itself. The [REVIEW] flags stay on these strings until it's recorded.

### V37. The five overnight calls of 21 November stand
- **The calls the Account Admin made for the owner overnight on 21 Nov stand, as the lead recommended them.** Part B's yes (R5) included them.
- They were "overnight D1" to "D5" in `docs/owner-queue.md`. Those numbers were that night's only; they aren't this file's D-series.
  - Data keeps design v3's display title, with its phone Lighthouse score at 99, as V33 allows for Learn.
  - Home's location note stays Design v2's short "Your location stays on your device." for this release. It gets another look with My care's privacy work.
  - Check's three open items wait while Check is off (V15).
  - The drop's three stakeholder reference images stay out of the public repository.
  - This release went without the Linux check (`scripts/linux-check.sh`), as R2 and step 15 did.

## 21 November 2026, evening (owner, in chat with the lead)

### V36. My care is built now, on the plan's recommended defaults
- **"also do it, stop dragging things, stop deciding what to build or not"**: the owner's words at 18:12:55 on 21 Nov 2026.
  - They came right after his "Yes, after release" to the question "Go through My care's open decisions after the release?".
  - The lead had just said the accounts weren't built, because of V28's phase A limit.
- **The lead's reading:** it lifts V28's limit for local work, meaning code that stores data, on a branch, with made-up data only, on a local Worker and a local D1.
  - The plan's "Recommended default" column (`docs/MY-CARE-PLAN.md`, section 11) is taken as the answer to decisions 1 to 6 and N1 to N12.
  - These are defaults taken, not answers given one by one, so each can still change.
- **Still the owner's, asked when they block:**
  - any Cloudflare resource, and any push;
  - an SMS or email provider (production only);
  - Workers Paid (N8);
  - which Cloudflare account (N11);
  - the DPO (decision 5);
  - the handover (decision 9).

  Decision 8 and the [REVIEW] items go to the consulting doctor.
- **Unchanged:**
  - no real patient data, at any point;
  - medical wording only from the design files or the content pack;
  - the stage names stay provisional until the doctor confirms them.
- The work is on the local branch `build/18-my-care`.

## 21 November 2026 (owner, in chat with the lead)

### V35. The skip link hides by its own height
- **The skip link hides by its own height plus 16px, not at README:127's fixed `top: -64px`, and the fix ships before production.** The lead found that large text makes the hidden link taller than 64px, so its bottom shows at the top of every page, on the live site too. The lead asked "Fix the skip link that peeks out at large text before production too?" and the owner answered "Yes, fix it" on 21 Nov 2026 (by 04:19).
- At the default text size the link is 48px tall, so its hidden place is README's -64px exactly, and focused it sits at 8px, as README:127 says. It departs from README only where the link is taller: with a larger default text size, or where Filipino's wraps, on pages 220px wide or narrower. Built in 799eb04; its checks are in `docs/AUDIT-build.md` (step 17).

## 20 November 2026 (owner, in chat with the lead)

### V34. From 768px the lungs may be Home's largest paint
- **On tablets and desktop, where the lungs show (V32), they are Home's largest paint, a little later than the headline was.** The lead explained that the largest paint comes at about 0.6 s instead of 0.4 s, that desktop Lighthouse still scores 100, and that both times are far under the 2.5 s mark for "good". The lead asked "Accept the slightly later largest paint on tablets and desktop, or fix it anyway?" and the owner answered "Accept it" on 20 Nov 2026 (15:11).
- Measured on 20 Nov in the calm Lighthouse rerun (`docs/AUDIT-build.md`, step 17): on desktop, Home and `/fil` score 100 in light and dark, with the largest paint at 0.61 to 0.62 s against 15.7's 0.37 s. Phones don't load the lungs (V32) and stay at 100.
- It departs from the owner's step 17 rule that the lungs don't delay the largest paint, from 768px up only.

## 19 November 2026 (owner, in chat with the lead)

### V33. Learn's display title: 99 accepted
- **Learn's mobile Lighthouse score may be 99 instead of 100 with design v3's display title (Atkinson 500).** The lead asked "Learn's large title costs one Lighthouse point (99). Accept it?" and the owner answered "Accept 99" on 19 Nov 2026.
- This is the one exception to step 17's "Lighthouse mobile scores are unchanged or better": every other page stays unchanged or better. Preloading the 500 weight didn't recover the point (measured 19 Nov).
  - Lead's reading (20 Nov): this covers `/fil/learn` too, the same page and title in Filipino. 15.7 didn't measure it; on 20 Nov it read 99 against the live code's 100. Data's title, a different page, went to the owner as its own question (owner queue).

### V32. No lungs on phones
- **Home's lungs show from 768px up only; phones don't load them.** Step 17 measured Home's phone Lighthouse score at 95 to 98 with the lungs (the largest paint at 2.3 to 2.9 s) and at 100 with them off (1.7 s). The lead asked "How should the lungs work on phones?", offering no lungs on phones (tablet width and up only), keeping them and accepting 95 to 98, or loading them just after the headline. The owner answered "No lungs on phones" on 19 Nov 2026.
- This departs from HANDOFF's "Small and cropped on phones" (Design v3, Home). It keeps the owner's own budget for step 17: "Lighthouse mobile scores are unchanged or better", and the lungs don't delay the largest paint.
- Learn's display title, open here, was answered the same day: V33.

## 18 November 2026, later (owner, in chat with the lead)

### V31. The planner's three shorter stop texts ship, still under the clinical review
- **Design v2's shorter explanations replace the planner's three stop texts, and they keep [REVIEW].** The lead asked "Ship the planner's three shorter stop texts, still flagged for the clinical review?" and the owner answered "Yes, ship them" on 18 Nov 2026.
- The strings are `care.stopText_xray`, `care.stopText_test` and `care.stopText_meds`, in English and Filipino, from the drop's `design/v8/tbph-core.js` (lines 178 to 180 and 199 to 201). Their Filipino is FIL-REVIEW, as prototype Filipino always is. Old and new texts are in `docs/copy-overrides.md` › "Step 16: the drop (V24, V30)". Step 16 built them (12477bb).
- This doesn't settle the clinical review. The three texts go to the consulting doctor through the owner with the rest of the [REVIEW] list, and the release gate still counts them: 20 strings with L6's figure (V30).

### V30. Learn visuals and Design v2 are built first
- **Step 16 builds v9's figures and Design v2's shorter copy and motion; step 17 builds design v3.** The lead asked "Build Learn visuals and Design v2 as step 16, then design v3 as 17?" and the owner answered "Yes, 16 then 17" on 18 Nov 2026.
- Step 16: the seven figures on Learn (HANDOFF › v9), Design v2's "Less text" and its "Motion". Not Design v2's themes (V25) or its TB lab data slot (Data2Care), which needs an outside service. The lead's brief is `docs/step-16-learn-visuals.md`.
  - Lead's correction: the lead's question said the shorter copy is in the drop's pack. Only the Learn and Check trims are; the rest is in the drop's prototype files, the owner's design copy, which the build cites as before. The planner's three stop texts, which are health copy under the clinical review, wait for the owner's answer. (The owner answered the same day: V31.)
- Step 17: design v3 on the public pages, as the owner's 18 Nov prompt (section 3) describes.
- The L6 figure is part of the L6 [REVIEW] and joins the clinical review's list.

## 18 November 2026 (owner, written to the lead)

The owner sent design v3 with My care (`tbph-2026-11-18d`, in "TB-PH design v2 missing (2).zip") with a written prompt at 12:35 on 18 Nov 2026, and asked for these six to be recorded as "18 November 2026, owner". V24 to V29 are the owner's items 1 to 6.

### V24. Design v3 is the design to build
- **"Design v3 (this drop) is the design to build."** Its files are overlaid on `design/v8/` (files of the same name replaced; `v1/`, `prototype/` and `pipeline/` stay). Read `design/v8/README.md` first, then the files in the order it gives. Where it or `design/v8/HANDOFF.md` differs from older documents, they win.
- Design v3 builds on two drops the repository never built: v9 (10 Nov, the seven figures on Learn) and Design v2 (16 Nov, shorter copy and the motion). See "Still open".

### V25. Colours: the live palette stays
- **The live palette stays.** The five other themes (Sky, Slate and lime, Korea, US, Japan) and the header's theme switch are for design review only and don't ship.
- The palette's light values stay exactly as they are in `src/styles/tokens.css`. Lead's note: the dark values the owner chose in V16 to V19 stay too, unless the owner says otherwise.

### V26. Home: the backdrop and the two badges
- **The backdrop without the red "you are here" dot is accepted.** So are the two badges: TB testing sites, and cured or finished treatment. Both numbers are read from the data file at build time.

### V27. The tab bar has five tabs
- **Five tabs, in this order: Find care, Check, Learn, Data, My care.**
- A tab shows only when its page is live. Check stays off until its clinical review is done. My care stays off until it ships. The one route list drives this, and a hidden page leaves no gap.
- This settles decision 7 of the My care build plan (`design/v8/design_handoff_tb_ph/reference/my-care-build-plan.md`).

### V28. My care: approved in principle, phase A only
- **My care (accounts and records) is approved in principle, phase A only for now:** a written plan, `docs/MY-CARE-PLAN.md`, on `plan/my-care`. Section 4 of the owner's prompt replaces the prompt at the end of the build plan.
- Until the owner approves the plan and answers the build plan's decisions 1 to 6: no code that stores data, no Cloudflare resources, and no SMS or email service. No real patient data goes into the alpha at any point.
- Decision 8 and every item marked [REVIEW] go to the consulting doctor through the owner.

### V29. Hosting: the alpha on the owner's personal accounts
- **The alpha runs on the owner's personal GitHub and Cloudflare accounts with made-up data only.** It moves to the official Amazing Labs accounts after approvals and testing, as section 9 of the build plan describes.

### What these go against (flagged to the owner on 18 Nov)
- V28 and V29 go against PLAN.md's summary and CLAUDE.md, which say the site is static and frontend-only with no accounts and no backend, and against the privacy row the owner approved for a build without Check (Q9): "There are no accounts, and we don't collect personal information." Phase A is a plan, so nothing changes yet. Before My care ships, the owner rewrites the privacy text, and PLAN.md and CLAUDE.md change with it.
- These give way to the drop unless the owner says otherwise:
  - the theme-color metas (step 15: #F1F3F4 and #0E1417) follow `--tb-chrome` (#DCE6E5 and #13272C), as the owner's section 3 asks;
  - "paired screenshots match the prototype" keeps the recorded departures: V22 (one finger scrolls past the map) and V23 (the Filipino badge wraps at 320px, the Commute button's padding, the filter segments' width);
  - CLAUDE.md's "If the spec and the prototype disagree, the README wins" now reads with the drop's rule that `HANDOFF.md` wins over the v6 spec.

### Still open
- Whether v9 (Learn visuals) and Design v2's shorter copy and motion are built first: answered the same day (V30, yes: step 16, then design v3 as step 17).
- The build plan's decisions 1 to 6 (they block phase B), 8 (the consulting doctor) and 9 (when the handover happens, and who holds admin access).
- The drop's three stakeholder reference images (`references/`) are kept out of the public repository: they show other organisations' pages.

## 14 November 2026 (owner, in chat with the lead)

### V23. Step 15's defaults stay as they went live
- **The owner keeps every step 15 default listed under "Now" in `docs/owner-queue.md`.** The owner answered "Keep them all" to the lead's question "Keep all of step 15's defaults as they went live?" on 14 Nov 2026, after the lead's review of the stand-in lead's step 15 work (9075def to ddb4317) found no defects.
- From step 15.4 (worst-case data):
  - in Filipino, the Government badge "Pampubliko (libreng gamutan sa TB)" wraps onto two lines on a 320px phone, instead of the brief's `white-space: nowrap`; no shorter badge is needed;
  - Call keeps the launch rule (audit O10, option a): it dials the first number any phone can dial, and the whole phone field stays under Details;
  - the two small departures from v8: the Commute button in a route row pads 14px instead of 18px, and the filter segments are at least as wide as their longest word.
- The lead's calls in step 15:
  - no GitHub Actions (V21), with the Linux check in Docker on the Mac;
  - phone feel (15.3): Home's "I need" rows and Check's answers get the pressed state; a do-nothing touch listener lets iPhones show it; the Filters sheet is sized in `dvh`;
  - the Places map (V22): the device's main pointer decides, so a touch-screen laptop keeps one-finger drag, and no two-finger hint is written;
  - the Filters sheet (15.5): no spring or rubber band when it's pulled up.
- Nothing changes in the site, so nothing needs a release.

## 13 November 2026 (owner, in chat with the stand-in lead and the Account Admin)

### R4. The owner checks step 15's device list after the release
- **The owner checks the device list on a real iPhone and an Android phone, after the release.** The owner answered "I'll check them" to the stand-in lead's question "Who checks the site on a real iPhone and Android phone after the release?" on 13 Nov 2026. The list is "The device list (step 15)" in `docs/AUDIT-build.md`.
- **Done the same night:** the owner reported "check done, its great, even the night mode" on 13 Nov 2026. No item was reported failing.

### R3. The step 15 release ships the strings that wait on the clinical review (release key [review])
- **The owner accepts the release check's [review] key for the step 15 release:** the 13 strings R1 lists ship again before their clinical review. Twelve are word for word what the launch shipped; `learn.l6_p5`'s em dash became a full stop, in English and Filipino (the v8 pack, V8). The owner answered "Yes, release" to the stand-in lead's question "Release step 15 to the live site, with the 13 review strings as at launch?" on 13 Nov 2026, and gave the Account Admin the same answer before it ran the release.
- **What follows:** the release ran `npm run release-check -- --accept=review`, and the gate accepted [review] only (`docs/release-2026-11-13.md`). Like R1, this covers one release: a later release asks again.
- **Still open:** the clinical review itself. The [REVIEW] flags stay on these strings until it is recorded.

## 11 November 2026, after step 15.3 (owner, in chat with the stand-in lead)

### V22. On touch screens, one finger scrolls the page past the Places map (audit O9)
- **Option (a) of audit O9.** The stand-in lead asked "Fix the Places map's one-finger drag (audit O9) now?" after step 15.3, and the owner answered "Yes, fix O9" on 11 Nov 2026.
- Where the main pointer is a finger (`pointer: coarse`), the map no longer pans with one finger, so one finger scrolls the page past it. Two fingers pan and zoom the map. With a mouse or trackpad, dragging is unchanged.
- This departs from v8's Places prototype, which keeps Leaflet's one-finger drag (`L.map(el, { scrollWheelZoom: false })`).
- The smaller fix the 15.3 report put with it: Leaflet's own hover looks on the map's controls (the zoom buttons, the credits, a popup's close button) show only with a mouse, like the site's own (B29).
- No hint was written. If testers on the device list don't find the two-finger pan, a hint is new copy and comes back to the owner.

## 11 November 2026, 16:42 (owner, in the Account Admin's chat, relayed to the stand-in lead)

### V21. No GitHub Actions (goes further than D22's 6 November amendment)
- **TB Health uses no GitHub Actions, and neither do the owner's other personal projects.** The owner said it in the Account Admin's chat, which relayed it to the stand-in lead: "we wont use the run actions, we only did that before for the kitamo, but these are not website products that require a prod, these are personal projects".
- No workflow is planned, added or fixed. Every check runs locally on the Mac, through the memory guard (`_handoff/lowmem-run.sh`). The Linux check is `scripts/linux-check.sh`, in Docker on the Mac (D22, amended 6 Nov). The launch went without it (R2); whether a later release runs it is the owner's call. It hasn't been run yet.
- D22's 6 November amendment had kept `.github/workflows/ci.yml`, manual only, "if the hold is lifted". This decision goes further: there's no GitHub run to keep it for.
- **The stand-in lead's call, which the owner can object to:** step 15.7 removed `.github/workflows/ci.yml`. It had only a manual trigger, and GitHub refused each run started with it before any step ran (D22). `scripts/linux-check.sh` is now the only definition of the Linux check, and HANDOVER and PLAN's D22 say so. The decision waited for 15.7 because the step 15.3 session shared the checkout.

## 11 November 2026 (owner, in chat with the stand-in lead)

Why: the lead on the main account paused at its weekly limit on 11 November. Until it resets (Friday 13 November, 1 PM Manila), a session on the desktop account is lead and builder. It put the open points from the lead's handoff and from the step 15.2 reviews to the owner, each with a default. The owner answered "Use the defaults", so V15 to V20 are those defaults.

### V15. Open points from the lead's handoff
- The data file's title keeps its em dash ("TB in the Philippines — data pack"). It's never shown, and the pipeline writes it.
- Learn L5 cites S13 only, as the v8 pack does. S24 isn't added.
- check-dashes stays strict: a build stops if a PhilHealth clinic name or address has an em dash. HANDOVER's refresh notes are to say so (step 15.7).
- The dark contrast pairs: v8's HANDOFF has no list, so the contrast test checks the light pairs against the dark values, plus the pairs dark mode adds.
- The old Jr. Builder's notes on the Linux check in Docker go into HANDOVER, with the results marked "not run yet".
- The test copy is built without Check (`TBPH_CHECK=false`), like production.

### V16. The primary button's hover in dark mode is #288287
- theme.css's #2A878C gives white text 4.25:1. That's under AA for the two 18px bold labels: "Clear filters" on Places, and the button at the end of Data's story.
- #288287 is the nearest shade of it that reaches 4.5:1 (4.53:1), and it's still lighter than the resting #22777C.
- Light mode is unchanged.

### V17. Selected segments and the current language in dark mode
- They take the look v8 gives Data's d5 toggle (Data.dc.html): an Ink fill (#E7ECEF) with Surface text (#182126), 13.7:1.
- theme.css's ink-fill (#44535C) was 2.05:1 against the surface, under the 3:1 a state needs.
- Light mode is unchanged. The info disc and the skip link keep ink-fill.

### V18. Over the Places map, the header and tab bar turn solid in dark mode
- The map keeps its light colours (V7), so the dark glass over it turns grey and the current tab's label falls to about 3.1:1.
- While the map shows, the bars take the solid fallback that Increase Contrast and Reduce Transparency already use.
- Light mode is unchanged.

### V19. Dark values accepted as they are
- d2's "Missed" label stays as it is for now: 4.42:1 in dark, 4.48:1 in light.
- These stay under 3:1 in dark only, because the same information is also given in text:
  - the progress and stop lines (1.98:1);
  - the dot story's died against fell-ill dots (2.50:1);
  - d7's "Not evaluated" and "Treatment failed" swatches (1.17:1).
- The dot story's "died" legend swatch stays Ink, so it matches the dots. DotStory.dc.html's legend uses ink-fill.

### V20. The dot story's Filipino label for beat 4
- It calls the died dots "itim" (black), but in dark mode they're near-white.
- The wording stays for now and goes on the Filipino review list (`docs/owner-queue.md`).

## 4 November 2026, fourth batch (owner, written to the lead)

Why: the owner compared the live site (https://tb-ph.pages.dev) with the v8 design project and approved a fix pass, step 15 (`docs/step-15-fix-pass.md`). The owner sent this batch with `TB-PH-v8.zip` on 10 November 2026 and asked for it to be recorded as "4 November 2026, owner, fourth batch". **Where it differs from PLAN.md, it wins.** R2 (the v6 design) covered the launch; from step 15 on, v8 applies. V6 to V14 are the owner's items 1 to 9.

### V6. v8 is the newest design reference
- **`design/v8/` is the newest design reference. Wherever v6, v7 and v8 differ, v8 wins.** `design/v8/HANDOFF.md` lists every change under "v7" and "v8".
- `design/v8/` is the zip's `design-v8/`, copied unedited. It's reference only: don't edit it. V1's `design/v7/` never reached the repository.

### V7. Dark mode ships (overrides D2)
- Use the `--tb-*` tokens in `design/v8/theme.css`. Light values are unchanged; dark values apply with `prefers-color-scheme: dark`. **No in-app switch.**
- These keep their colours on purpose:
  - the urgent Film screen and its white "Call 911" button;
  - the saved summary image, which is always light;
  - the map tiles and markers.
- In dark mode the dot story's TB red is `#F26A72`, D14's TB red in dark mode. The other dark values are in `design/v8/DotStory.dc.html` › `applyScheme` (step 15.2).

### V8. No em dashes in copy (overrides D6)
- The copy baseline is now `design/v8/design_handoff_tb_ph/reference/content-and-data-pack.md`, the v8 pack. It has no em dashes and uses the owner's approved wording.
- The parity test points at it, and every changed string is logged in `docs/copy-overrides.md`.
- En dashes stay for ranges and empty table cells.

### V9. Page titles use " | " instead of " — "
- In English and Filipino:
  - "TB PH | Find your way to TB care"
  - "Learn about TB | TB PH"
  - "TB PH | Hanapin ang daan papunta sa gamutan sa TB"
  - "Alamin ang TB | TB PH"
- `og:title` follows the same pattern.

### V10. Learn L5, step 1
- EN: "A health worker asks about your symptoms and may send you for a chest X-ray. PhilHealth's YAKAP package (formerly Konsulta) covers chest X-rays for members registered at a YAKAP clinic."
- FIL, flagged FIL-REVIEW: "Tatanungin ka ng health worker tungkol sa iyong mga sintomas at maaaring ipa-chest X-ray ka. Sakop ng YAKAP package ng PhilHealth (dating Konsulta) ang chest X-ray para sa mga miyembrong rehistrado sa isang YAKAP clinic."

### V11. The Filipino label for Accessibility is "Aksesibilidad"
- It's used for the footer link and the About section heading, and flagged FIL-REVIEW. The English stays "Accessibility".

### V12. Claims keep the 4 November rounding
- The rounding in `data/claims.json` stays as supplied on 4 November (V5).
- `build_claims.py` is replaced with `design/v8/design_handoff_tb_ph/pipeline/build_claims.py`, so future refreshes keep the same rounding. The lead checked on 10 November: the repository's copy (`design/design_handoff_tb_ph/pipeline/build_claims.py`; there is no top-level `pipeline/`) and `data/claims.json` were already identical to v8's, so neither changed.

### V13. glisse is not adopted
- It's React-only, pre-1.0, and its SVG refraction is heavy for low-end Android phones. It also has no reduced-transparency or high-contrast fallback.

### V14. New skills for step 15
- In `.claude/skills/`: `mobile-native`, `break-ui`, `review-animations`, `animation-performance`, `emil-design-eng` and `apple-motion`. `apple-motion` is the motion skill from skills-main, renamed so it doesn't clash with the HIG `apple-design` skill. The builder uses them in step 15.
- They're in the checkout's `.claude/skills/` on the owner's Mac, with the zip's `apple-design` (the HIG skill), not in the repository. The Mac's user-level `~/.claude/skills/apple-design` is still the motion skill, so ask for the HIG skill as `apple-design-hig` (its user-level copy) to be sure which one loads.

### Still open
- Who builds step 15: the Jr. Builder moved to another project on 10 November 2026.

## 9 November 2026 (owner, in chat with the lead)

### A3. About: no contact email at launch
- **The site launches without a contact email.** The owner answered "launch without one" to the lead's question "Will you send the contact email, or launch without one?" on 9 Nov 2026. About drops the prototype's Contact section (its row was the "[email]" placeholder), and the accessibility text drops its last sentence, "If something doesn't work for you, tell us at [email]." (FIL "Kung may hindi gumagana para sa iyo, sabihin sa amin sa [email].").
  - `about.a11yText`: EN "We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA. The site works with a keyboard and screen readers, uses large text and strong contrast, and every chart has a table version. Known limitation: the optional map works best with a mouse or touch, so the same places are always listed as text." FIL "Layunin naming maabot ang Web Content Accessibility Guidelines (WCAG) 2.2, level AA. Gumagana ang site gamit ang keyboard at screen reader, malalaki ang titik at malinaw ang kulay, at may talaan ang bawat chart. Limitasyon: pinakamainam gamitin ang mapa gamit ang mouse o touch, kaya laging nakalista rin bilang teksto ang parehong mga lugar."
- **Still open:** a contact email, which brings both back.

### A2. About: the group's name and the intro
- **The group is Amazing Research Labs.** The owner sent "https://amazinglabs.org/ here is the team" on 9 Nov 2026. The site names it Amazing Research Labs (Amazing Research Labs Organization, Inc.), a nonprofit applied research organization. Only the organization is named on About, not its people.
- **The intro drops the partner hospitals.** The owner answered "Yes, drop it" to the lead's question "Drop "working with partner hospitals" from the About intro?" on 9 Nov 2026, as no partners are named at launch (A1).
  - `about.lede`: EN "TB PH is a TB awareness project by Amazing Research Labs, a team of researchers and data scientists. We turn public TB data into clear information so more Filipinos get tested early and finish treatment." FIL "Ang TB PH ay proyekto para sa kamalayan sa TB ng Amazing Research Labs, isang pangkat ng mga mananaliksik at data scientist. Ginagawa naming malinaw na impormasyon ang pampublikong datos tungkol sa TB, para mas maraming Pilipino ang magpasuri nang maaga at tumapos ng gamutan."
- **Still open:** the contact email for the Contact and Accessibility rows.

### R2. Launch on the v6 design with the current defaults
- **The launch keeps the current defaults:** the v6 design (the v7 zip, with dark mode and the v7 wording, isn't on the Mac), no Linux check before launch (D22, amended 6 Nov), the smaller design items O2–O27 as they are (`docs/audit-2026-11-05.md`), and no alt text for the link-preview image. The owner answered "Yes, v6 defaults" to the lead's question "Launch on the v6 design with the other defaults?" on 9 Nov 2026.
- **Still open:** v7 when its files arrive; the O items stay listed in `docs/owner-queue.md` for after the launch.

## 8 November 2026 (owner, in chat with the lead)

### R1. The launch ships the strings that wait on the clinical review (release key [review])
- **The owner accepts the release check's [review] key for the launch:** the 13 strings flagged [REVIEW] ship before their clinical review. They are the route's step titles and texts (`care.stopTitle_xray`, `care.stopTitle_test`, `care.stopTitle_meds`, `care.stopText_xray`, `care.stopText_test`, `care.stopText_meds`) and Learn's Treatment section (L6: `learn.l6_h`, `learn.l6_p1` to `learn.l6_p6`), all verbatim from the content pack. The owner answered "Yes, ship them" to the lead's question "Ship the 13 strings still awaiting clinical review with the launch?" on 8 Nov 2026.
- **What follows:** the release command runs `npm run release-check -- --accept=review` (HANDOVER, "Each release", step 4). Check stays out of the launch build (Q9).
- **Still open:** the clinical review itself. The [REVIEW] flags stay on these strings until it is recorded, and launch-check keeps listing them.

### A1. About: no partner-hospitals or medical-reviewer rows at launch
- **The About page launches without the prototype's "Our partners" and "Medical review" sections** (README:245 lists them; their rows were placeholders: "Partner hospitals (names and logos to come)" and "Health content reviewed by [name, credentials, hospital] on [date]"). The owner answered "Yes, drop both" to the lead's question "Drop the partner-hospitals and medical-reviewer rows for launch?" on 8 Nov 2026.
- **What follows:** About's page description no longer promises how the health content is reviewed: `meta.aboutDescription` EN "Who makes TB PH, privacy, accessibility, data updates and helpful phone numbers." FIL "Kung sino ang gumagawa ng TB PH, privacy, accessibility, mga update sa datos at mga numerong makatutulong." (the prototype's and Q3's wording without that clause, as the owner queue said it would be).
- **Still open:** the clinical review itself (Check, Learn L6) is unchanged and still pending; the sections come back when there are partner names or a reviewer to name.

### Q8. The OpenStreetMap credit (the owner's wording)
- **The owner approved the lead's draft** of the credit for the clinic positions. They are OpenStreetMap data, from the Nominatim lookups of the Q8 run (7 Nov), and OpenStreetMap asks for a credit wherever its data is used (PLAN.md, Q8: "wording yours"). The owner answered "Approve the credit" to the lead's question "Approve the OpenStreetMap credit for the site footer?" on 8 Nov 2026.
  - `chrome.creditOsm`: EN "Clinic positions:" FIL "Mga lokasyon ng klinika:". In every page's footer, under the data credit, it's followed by "© OpenStreetMap contributors", a link to https://www.openstreetmap.org/copyright, the same in both languages (the map already credits OpenStreetMap the same way).

### Q5. The privacy row (the owner's wording)
- **The owner approved the lead's draft** of `about.privacyServices`, the About › Privacy row on outside services (item 5 of the lead's launch wording list, drafted 7 Nov 2026). The owner answered "Approve all" to the lead's question "Do you approve the launch wording file as drafted?" on 8 Nov 2026. That approves items 5–17; items 1–4 (group name, contact email, partner hospitals, medical reviewer) ask for facts and are still open. It ships as written:
  - `about.privacyServices`: EN "TB PH serves its own fonts, so no font service sees your visit. Our web host, Cloudflare, sees your IP address, your browser and the pages you open. The map comes from OpenStreetMap, and only if you open it; OpenStreetMap then sees your IP address and the area on the map, which is around you if you used your location. Directions open in Google Maps, which then sees the place you chose. For Sakay.ph, we copy the address and open sakay.ph, which sees it only if you paste it there. Calls go through your phone." FIL "Ang TB PH mismo ang nagbibigay ng mga font nito, kaya walang font service na nakakakita sa pagbisita mo. Nakikita ng aming web host, ang Cloudflare, ang IP address mo, ang browser mo at ang mga pahinang binubuksan mo. Galing sa OpenStreetMap ang mapa, at kapag binuksan mo lang ito; makikita ng OpenStreetMap ang IP address mo at ang lugar na nasa mapa, na nasa paligid mo kung ginamit mo ang lokasyon mo. Sa Google Maps bumubukas ang direksiyon, kaya makikita nito ang lugar na pinili mo. Para sa Sakay.ph, kinokopya namin ang address at binubuksan ang sakay.ph; makikita lang nito ang address kung i-paste mo ito roon. Dumadaan sa phone mo ang mga tawag."

### Q3. Filipino page descriptions (the owner's wording)
- **The owner approved the lead's drafts** of the Filipino descriptions (items 13–17). The English stays the prototype's. `meta.installDescription` is the version for a build with Check; a build without Check ships `meta.installDescriptionNoCheck` (Q9 below).
  - `meta.aboutDescription`: "Kung sino ang gumagawa ng TB PH, paano sinusuri ang nilalamang pangkalusugan, privacy, accessibility, mga update sa datos at mga numerong makatutulong."
  - `meta.dataDescription`: "Ang TB sa Pilipinas sa mga numero: mga kaso, pagkamatay, mga kasong hindi natutukoy, pagsusuri, gamutan, pondo at pag-iwas, kasama ang mga pinagmulan at talaan ng bawat chart."
  - `meta.installDescription`: "Idagdag ang TB PH sa home screen mo. Bumubukas ito nang full screen, at nabubuksan pa rin ang planner, ang symptom check at ang Alamin kahit walang signal."
  - `meta.learnDescription`: "Ano ang TB, paano ito kumakalat, mga senyales at sintomas, sino ang mas nanganganib, libreng pagsusuri at gamutan, drug-resistant TB, pag-iwas, pamumuhay nang may TB, at mga maling akala."
  - `meta.placeDescription`: "Mga serbisyo, oras, telepono at direksiyon ng isang TB-DOTS center sa Pilipinas."

### Q9. Launch wording without Check (the owner's wording)
- **The owner approved the lead's drafts** for a build without Check (items 6–12). Each cuts the symptom check from a string that named it; the 404's lead says "This" above its single button. A build without Check ships these instead of the strings they replace, and leaves out `install.off2` and `home.bring3` (no new words):
  - `install.leadNoCheck`: EN "Add it to your home screen. It opens full screen, and once it has been opened, the planner and Learn still work without a signal." FIL "Idagdag ito sa home screen mo. Bumubukas ito nang full screen, at kapag nabuksan na minsan, gumagana pa rin ang planner at ang Alamin kahit walang signal."
  - `about.appTextNoCheck`: EN "Add TB PH to your home screen. It opens full screen, and once it has been opened, the planner and Learn still work without a signal." FIL "Idagdag ang TB PH sa home screen mo. Bumubukas ito nang full screen, at kapag nabuksan na minsan, gumagana pa rin ang planner at ang Alamin kahit walang signal."
  - `meta.installDescriptionNoCheck`: EN "Add TB PH to your home screen. It opens full screen, and the planner and Learn still open without a signal." FIL "Idagdag ang TB PH sa home screen mo. Bumubukas ito nang full screen, at nabubuksan pa rin ang planner at ang Alamin kahit walang signal."
  - `about.disclaimerTextNoCheck`: EN "This website provides general health information and does not replace a consultation with a doctor or health worker. In an emergency, call 911." FIL "Pangkalahatang impormasyong pangkalusugan ang ibinibigay ng website na ito at hindi ito kapalit ng konsultasyon sa doktor o health worker. Sa emergency, tumawag sa 911."
  - `about.privacy1NoCheck`: EN "There are no accounts, and we don't collect personal information." FIL "Walang account, at hindi kami kumukuha ng personal na impormasyon."
  - `notFound.leadNoCheck`: EN "The link may be old or mistyped. This will get you back on track:" FIL "Maaaring luma o mali ang link. Makatutulong ito:"

## 7 November 2026 (owner, in chat with the lead)

### Q7. Public launch tonight, at the free pages.dev address (answers Q7 in part)
- **The site goes public tonight, 7 November 2026, at the free `*.pages.dev` address** that Cloudflare gives the project. The owner answered "Public, free address" to the lead's question "What must be live tonight?". The other options were a public launch on a real domain, which would have to be bought and set up tonight, and a test copy only.
- **Why:** the owner's deadline is tonight.
- **What follows:**
  - The release is built with `SITE_URL=https://<subdomain>.pages.dev`, the address `pages project create` prints (HANDOVER, "Each release").
  - Installed apps are tied to that address. If a domain comes later, anyone who installed the app before the move has to install it again.
  - Under Q9 (4 Nov), the clinical review isn't done, so the launch is built with `TBPH_CHECK=false`.
- **Still open:** the domain (Q7), and the rest of what the launch needs from the owner (`docs/owner-queue.md`).

### Q8. The full clinic list: run the pipeline now
- **The owner approved the pipeline run.** The owner answered "Yes, run it" to the lead's question "May the builder fetch the full clinic list from PhilHealth now?". The question said what the run does:
  - downloads PhilHealth's TB-DOTS list, one PDF;
  - looks up about 2,100 clinic addresses on OpenStreetMap's Nominatim, one per second;
  - installs two Python packages, pdfplumber and requests.
- **The lead ran it** in the lead's scratch folder, not the builder's checkout, so the hour of lookups could start at once.
  - **The PDF:** `DOTS_093026.pdf`, "List of Accredited TB DOTS Clinics for CY 2026 Updated as of September 30, 2026".
    - It was the only TB-DOTS list on PhilHealth's page on 7 Nov 2026 (Last-Modified 15 Oct 2026).
    - 4,017,609 bytes, SHA-256 `afb171c6aff3a3a0ba0591b6f765b1afeebb746379ffd05c4f51803d77ecf612`.
  - **The parse:** 2,097 facilities in all 17 regions, rows 1–2,097 with no gaps or duplicates, and all 85 pages read as ruled tables.
  - **The lookups:** the pipeline's queries, parameters and 1.1-second pause, in one thread, with every result cached.
    - No contact email was given, so the User-Agent names the project's public repository: `TB-PH-route-planner (https://github.com/RawBeans02/tb-health)`. The owner can give an email instead.
    - Every city is looked up first. Then come the address and name lookups, starting with the cities that have the most clinics.
    - A clinic the lookups don't reach before the launch keeps its city's pin, and the site marks its distance as approximate.

## 6 November 2026 (owner, in chat with the lead)

### D22. Linux tests without GitHub Actions (amends D22)
- **The release audit doesn't wait for GitHub Actions.** The owner answered "Yes, skip Actions" to the lead's question "Should the release audit use the builder's Docker run instead of GitHub's CI?"
- **Why:** GitHub refused all five CI runs before any step started (42047181969, 42049823367, 42130658469, 42161612422 and 42169442426, 5–6 Nov). The cause was a billing hold on the GitHub account, not the code. Nothing else in TB Health uses Actions: pushes are plain git, and deploys go from the Mac to Cloudflare Pages (Q7).
- **The test evidence for step 14:**
  - the builder's full run on the Mac (the b941275 gate);
  - `ci.yml`'s steps, in its order, run on Linux in Docker on the Mac:
    - The owner approved this run on 6 Nov, answering "Yes, run them".
    - It runs against a fresh export of the pushed commit, with Node 22.23.4 and `CI=true`, in Microsoft's Playwright image for our version (`mcr.microsoft.com/playwright:v1.64.1-noble`).
    - Like CI, it ends with `npm audit`, which sends the dependency list to the npm registry that `npm install` already uses.
    - It differs from GitHub's machine in two ways: it runs on arm64 instead of x86_64, and it uses the image's fonts and libraries instead of the runner's.
- **`.github/workflows/ci.yml` stays,** with its manual trigger only. It never runs unless someone starts it, so it costs nothing, and it works again if the hold is lifted. Launch doesn't need it.

## 5 November 2026 (owner, in chat with the lead)

### Q7. Host: Cloudflare Pages (the domain is still open)
- **Cloudflare Pages, in a Cloudflare account used only for TB Health**, which the owner controls. The owner answered "Yes, Cloudflare" to the lead's question "Host TB Health on Cloudflare Pages, in an account used only for TB Health?" No KitaMo account, project or token is used.
- *Lead's reading, 5 Nov 2026, for the owner to overrule:*
  - Deploys are HANDOVER's direct upload with wrangler, run by the owner from a clean checkout of `main` (B72). No Git integration and no automatic previews.
  - Until launch, test copies are preview deploys: non-production builds with noindex, on a branch other than `main`, at a `*.pages.dev` address. A deploy to `main` is the public launch (B86).
  - The owner creates the Cloudflare account and an API token for it, and keeps the token in the Mac's Keychain. Wrangler gets it per command, like `GH_TOKEN` for pushes. There is no global `wrangler login`, because other projects on this Mac share that login (B86). The builder and lead sessions never ask for the token or use it. Only the release lines the owner runs read it. Like gh's token, it can be read by any program running as this Mac user (B88).
- **Still open:** the real domain. It's needed before launch, because it fixes the installed app's address, and HSTS then gets `includeSubDomains`.

## 4 November 2026, third batch (owner, written to the lead)

Why: PLAN.md was written from the v6 handoff. The owner asked for more changes after v6, and they're in the v7 prototype (`TB-PH-project.zip`, 4 Nov 2026). **Where v6 and v7 differ, v7 wins.**

### V1. v7 is the newer design reference
- `TB-PH-project.zip` goes into the repo unzipped to `design/v7/`. `design/v7/HANDOFF.md` › "v7" lists every change. *(Pending: the zip isn't on the Mac yet; the owner is adding it to the Downloads folder.)*
- `design/design_handoff_tb_ph/` (v6) stays untouched, except `pipeline/build_claims.py` (V5).

### V2. Dark mode ships (overrides D2)
- Use `design/v7/theme.css`. Its light values are the existing tokens; its dark values apply under `prefers-color-scheme: dark`. **No in-app switch.**
- These stay fixed (not themed) on purpose:
  - the urgent Film screen and its white "Call 911" button;
  - the saved summary image, which is always light;
  - the map tiles and markers.
- Contrast results are in HANDOFF › v7.
- In dark mode the dot story's TB red is `#F26A72`, the red token's dark value (amends D14).
- QA covers every page in light and dark.

### V3. No em dashes in copy (overrides D6)
- Where v7 changed a string, **the v7 wording is the owner's approved wording.** Ship it, log each case in `docs/copy-overrides.md`, and run the parity test against the v7 wording for those strings. This covers:
  - page titles (e.g. "Check symptoms | TB PH");
  - the footer safety line;
  - the sector badges "Government (free TB care)" and "Private (fees may apply)";
  - "Hours not listed. Call first.";
  - the Check intro and result texts;
  - "[partner clinicians, pending]" (the clinical review itself is still pending);
  - the Learn and Data lines listed in HANDOFF › v7.
- Any other copy string that still has an em dash: **list it for the owner. Don't reword it.**

### V4. DOH hotline 1555 is verified (closes that `[VERIFY]`)
- About's note uses the v7 wording:
  - EN: "Press 2 for the National Patient Navigation and Referral Center."
  - FIL: "Pindutin ang 2 para sa National Patient Navigation and Referral Center."
- Sources the owner gave:
  - GMA News, 2025: a DOH official named 1555 as the DOH hotline, alongside 911. https://www.gmanetwork.com/news/topstories/nation/953374/doh-habagat-evacuation-drinking-water/story
  - DOH-led inter-agency advisory, 29 Sep 2023: callers choose option 2 at 1555 for patient navigation and referral. https://bmb.gov.ph/wp-content/uploads/2023/10/PhiICZ_Advisory_on_Henipavirus_29Sep2023.pdf
  - Daily Tribune, 28 Apr 2025: DOH hotline 1555, option 2, for medical emergencies. https://tribune.net.ph/2025/04/28/bulusan-volcano-erupts-alert-level-1-raised
- The Sakay.ph deep links stay `[VERIFY]`.

### V5. The content conflicts are resolved (the list under D5 and §7.3)
- The claims now use the content pack's rounding:
  - about 7,500 deaths (the 2025 milestone, `target-endtb`);
  - 27,900 people with drug-resistant TB (`tx-dr`);
  - 14% and 12% for the trend since 2015 (`burden-trend`).
- `data/claims.json` and `design/design_handoff_tb_ph/pipeline/build_claims.py` are replaced with the owner's versions. The owner chose to overwrite the v6 copy of `build_claims.py`. The lead checked that only those three claims changed (EN and FIL); ids, order and sources are the same, and only `meta.generated` moved to 2026-11-04.
- No pipeline run is needed. D5's default (the d1–d15 takeaways stay the pack's text) still applies.

### Still open
Q7 (host and domain), Q8 (full clinic list), Q11 (WHO 2026 report), Q12 (lapsed accreditations), the Filipino descriptions (Q3) and the privacy text (Q5).

## 4 November 2026 (owner, in chat with the lead)

### Plan
- **`docs/PLAN.md` approved** as revised after the independent review (commit `7ea78ff`). The builder may start step 1 (scaffold) on `build/01-scaffold`.
- Q4–Q13 stay open. The lead asks the owner before the steps that need them (grouping as in §7.1). Until then, §7.2 defaults apply.

### Q2. Language URLs
- **Filipino at `/fil/…`**, English at `/…`, both prerendered (PLAN §4.2).
- **(a) Toggle:** two links with `aria-current` on the current language, replacing README's buttons with `aria-pressed`. Log it in `docs/copy-overrides.md` as a deliberate change from the README.
- **(b) Saved choice:** a reader whose saved choice (`tbph-lang`) is Filipino is sent from **every English page** to its `/fil/` twin, keeping query and hash. Not only `/` and app launch.
- (c), (d): accepted as the costs of this option (Filipino titles and descriptions; both-language copy on Check, Places and Home).

### Q3. Copy source
- **Approved as proposed:**
  - Content-pack copy (incl. §1 global and §5 Places) ships verbatim and parity-tested.
  - Where the pack has nothing (planner, Place, Install, 404), the prototype's strings ship verbatim, flagged for EN/FIL review.
  - Where README wording differs from the pack, **README wins**. Every case is listed in `docs/copy-overrides.md` for the owner to confirm.
  - The stop explanations ("Get a chest X-ray…", "usually in 6 months") ship flagged `[REVIEW]` with Learn L6.
- **No newer content pack.** `design/design_handoff_tb_ph/reference/content-and-data-pack.md` is the latest; build from it. (The `tb-ph-content-and-data.md` cited in design prompt v2 isn't coming.)
- **Filipino descriptions for About, Data, Install, Learn and Place: the owner will supply them later.** The builder lists the strings needed (origin `owner`) and writes none. They stay blocking items in `launch-check` until supplied; the build carries on meanwhile.
- Follows from Q3 = yes: defaults D10 and D11 apply as written.

### Q4. Privacy in URLs and location (asked ahead of step 3–4)
- **Approved as recommended:**
  - `near` goes in a URL only when it matches a known city or province, never free text such as a home address.
  - Location is asked for only when the visitor taps "Use my location", including on `?loc=gps` links, which show that button instead of prompting.
  - Fix the prototype bugs: the one-letter search (82 rows), the reused stale location fix, and Retry re-prompting.
- **(a) Place links carry only `id` and `stop`.** No `need`, `near` or `loc` in links into a place page (`need=meds` hints at treatment, and links reach browser history and host logs).
- **(b) No GPS distance on the Place page.** It shows a distance only from a typed `near` (a known city or province); there's no new location control and no new copy.

### Q6. Facility data (asked ahead of step 4)
- **Approved as recommended:**
  - If the facility list fails to load, production shows "could not be loaded / Try again". It never silently falls back to the 93-row sample.
  - Stable place ids derived from the normalised name + city + province, with a suffix on collisions and an alias map so old links keep working. `prepare-data` reports which ids changed between refreshes.
  - One prerendered page per place and language.

### Q5. OpenStreetMap tiles and the privacy text (asked ahead of steps 5 and 10)
- **Use the public OpenStreetMap tile server** for the optional Places map, as specced. Add `tile.openstreetmap.org` to the CSP's `img-src` (and nothing else) when the map is built.
- **The owner writes the new EN/FIL About privacy rows** (self-hosted fonts, map tiles, the host). The builder writes none: they're `owner` strings that block in `launch-check` until supplied.

### Q9. Launching without Check (asked ahead of step 7)
- **Yes: the site may go live without `/check`** if the clinical review isn't done by launch. Check is still built in full. One build-time switch leaves it out of the nav, the phone tab bar, the manifest shortcuts and the sitemap; the tab bar then shows the remaining tabs.
- *Lead's reading, 4 Nov 2026, for the owner to overrule:* "without `/check`" means the page isn't published at all. With the switch off:
  - `/check` and `/fil/check` aren't built, so they get the 404, and the service worker doesn't precache them;
  - every standalone link or button to Check in page content (the 404's "Check symptoms" button, and later Home and Learn) is dropped by the same switch;
  - where dropping a link would leave a sentence that still mentions the check, the builder lists it for the owner and doesn't reword it.

### Q10. Check question titles (asked ahead of step 7)
- **TB red, as specced** in the README (not Ink as AUDIT-v6 suggests).

### Q13. No-X-ray rule (asked ahead of step 3)
- **README:293's rule:** the referral note shows only when no confirmed X-ray site exists at all, not when none is within 10 km.

### Search quirks kept from the prototype (asked during step 4)
- **Fix all three.** None needs new copy:
  - common abbreviations find their place, e.g. "QC" finds Quezon City. A short abbreviation list is kept as data, and each entry is listed for the owner;
  - two letters match only the start of a word ("ab" no longer matches Malabon, Cabanatuan or Tabuk);
  - a typed city is placed at the centre of its clinics' pins, worked out from our own data, not at its first clinic's pin (which made the nearest clinic read "about 1 km").

## 30 October 2026 (owner, via the Account Admin)

### Q1. Node
- Node 22 LTS through nvm for tb-health only, pinned in `.nvmrc`. nvm's default alias and the global/Homebrew Node stay unchanged (the KitaMo builders use them).
