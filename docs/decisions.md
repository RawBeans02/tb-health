# TB Health — owner decisions

Decisions the owner (Rovince) made, recorded by the TB Health lead. Question numbers refer to `docs/PLAN.md` §7.1. A decision counts only once the owner has given it; recommendations and defaults in PLAN.md are not decisions until they're listed here (or, for §7.2 defaults, until the owner overrides them).

The lead keeps this file. The Jr. Builder reads it and doesn't edit it.

## 22 and 23 December 2026 (owner, in chat with the lead and in Acc Admin's chat)

### V45. The map fix goes first, and the version stays 1.3.0
- **The problem** (found by the lead in a check of the code, 22 Dec 2026): on Find care, the map was an empty grey box when it was opened a second time. After a failed load and "Try again", it opened with its tiles and pins out of place.
- **The owner's answer** (22 Dec 2026, about 15:54, in chat with the lead): "Map fix first".
- **What it decides:** the fix comes before the rest of the work. It isn't a yes to a push or a deploy; those are R9.
- **The change:** 497206e and 2996851, on `main`'s f6a6fa5. No words changed.
- **The version:** About keeps "Version 1.3.0", with no new tag, as for the Home fix (V44). That's the lead's default, which the release lines named; the owner didn't say otherwise.
- **As released:** live on 23 Dec 2026 at 01:37:33 as deployment 47a8b63d, on R9. The record is `docs/release-2026-12-23.md`.

### R9. The map fix release ships the strings that wait on the clinical review (release key [review])
- **The questions** (Acc Admin, 22 Dec 2026, asked as two): pushing 2996851 to `main` and making it live; and accepting again that the texts waiting for the doctor's review aren't reviewed yet.
- **The answers** (the owner, in Acc Admin's chat): "Yes, push and deploy" on 22 Dec at 21:33, then "Yes, accept review" on 23 Dec, before the deploy at 01:37:33. Nothing went live between them.
- **What it decides:**
  - 2996851 (V45) goes live with `--accept=review`, as R5 to R8 did.
  - [review] is the care stops' titles and texts for the x-ray, the test and the medicines, and 14 Learn strings, which wait for the doctor's review.
- **The record:** `docs/release-2026-12-23.md`.

## 17 December 2026 (owner, in chat with the lead and in Acc Admin's chat)

### V44. Home names the typed town, as Find care does (V40 on Home); the version stays 1.3.0
- **The problem** (a review of the live website the owner shared on 17 Dec 2026, confirmed in the code by the lead): since V39 every clinic sits on its town's point. So after a town was typed on Home, each of that town's clinics said "about 1 km", and so did the heading ("The nearest is about 1 km away."). Find care has named the town instead since V40. V1.3.0 left Home as it was, as a default.
- **The change** (`build/32-home-in-town`, d031293, on `main`'s 43c5394):
  - **Rows:** a row of Home's route in the typed town says "In {town} · " and its sector words ("Sa {town} · " in Filipino), with no distance, as on Find care. The words are Find care's `rowInTown`, so there's nothing new to review.
  - **The heading:** it leaves out "The nearest is … away." when the nearest row is in the typed town. Every town that can be typed has a clinic on the list: 0 of the 1,275 keep the sentence (the lead's count over every route). So it shows only for a province, as all 74 still do, or after "Use my location".
  - **Place pages:** one opened with a typed `?near=` in its own town shows no distance. No link on the site adds `near` to a place page (Q4a).
  - **Unchanged:** rows in other towns, a typed province and "Use my location". No CSS changed.
- **The owner's answer** (17 Dec 2026, in chat with the lead, received by 13:58): "I approve the scope of the distance-display fix. Keep Version 1.3.0 and document the commit and rollback point. Please confirm the remaining clinical review exception separately before production deployment. Once authorized, proceed with deployment and post-release verification."
- **What it decides:**
  - Home follows V40, in place of V1.3.0's default "Home as it is".
  - About keeps "Version 1.3.0". There's no new tag: `v1.3.0` stays on 0636d6f.
  - The commit is d031293 (`d031293706e625350b2ab791e29dbb21318bdca6`). Its way back is V1.3.0's deployment 7e439b11 (0636d6f), as "Rolling back" in HANDOVER says.
  - The release's [review] exception needs its own yes from the owner before the deploy, apart from the yes for the push and the deploy. [review] covers the health texts that wait on the clinical review: Home's three stops' titles and texts, and Learn's L6 with its figure.
- **What it doesn't decide:** the rest of that review: a new top of Home, the headline and button words, call-first buttons and three pictures. It changes the website's look, so it waits until the doctor has seen it, as the owner chose on 17 Dec.
- **As released:** live on 17 Dec 2026 at 14:28:51 as deployment acf7a73c, on R8. The record is `docs/release-2026-12-17.md`.

### R8. The Home fix release ships the strings that wait on the clinical review (release key [review])
- **The questions** (Acc Admin, 17 Dec 2026, asked as two, as V44 requires): accepting again that the texts waiting for the doctor's review aren't reviewed yet, then pushing d031293 to `main` and making it live.
- **The answers:** "Yes, accept review", then "Yes, push and deploy" (the owner, in Acc Admin's chat, 17 Dec 2026, before the push at 14:27:21).
- **What it decides:**
  - d031293 (V44) goes live with `--accept=review`, as R5 to R7 did.
  - [review] is the care stops' titles and texts for the x-ray, the test and the medicines, and 14 Learn strings, which wait for the doctor's review.
  - About keeps "Version 1.3.0", with no new tag (V44).
- **The record:** `docs/release-2026-12-17.md`.

## 8 December 2026 (owner, in Acc Admin's chat and in chat with the lead)

### V43. The chatbot proof: Claude, the owner's own key capped at $20 a month, and the boss as team
- **The questions** (Acc Admin's card, 8 Dec 2026, about 19:10, relayed to the lead): which AI service to use and whose key pays, with a cap of $20 a month; whether the boss counts as inside the team for the demo; and what the boss meant by "new design".
- **The owner's answers:**
  - "Claude, my own key (Recommended)". The others offered were two other ways to pay and no AI service yet.
  - "Yes, he's team (Recommended)", to "For the chatbot demo, does your boss count as inside the team, so the doctor's check is needed only before anyone else uses it?". The other was "No, doctor first".
  - "My care's V3 designs". The others were "The website's design (Recommended)" and "Both".
  - Then "Yes, deploy it off" (8 Dec, by 19:32), to "Deploy the thin chatbot page tonight, switched off, once the lead has reviewed it?": the chatbot's first Worker, deployed switched off.
- **Later answers on the same proof:**
  - "Approve them" (9 Dec 2026, in chat with the lead, received 04:33), to "Approve the chatbot page's English lines as listed?": the lead's English lines for the page, in `chat/src/copy.ts`. The line about the AI is the owner's own, from V42. The Filipino stays FIL-REVIEW.
  - "Yes, both" (9 Dec 2026, in Acc Admin's chat, about 04:33): the chatbot at 13cac22 deployed switched off (with My care's V1.4.0, on its own line).
  - "Yes, run the test" (in Acc Admin's chat, relayed 11 Dec 2026): once the key is set, the 3-question check and one full run of the test set (about $1), then off. Another run needs another yes.
  - "Yes, push it too" (11 Dec 2026, in Acc Admin's chat): the chatbot's code goes to GitHub as `build/24-chat-proof`.
  - "Yes, today" (relayed 11 Dec 2026): the owner sets the key that day, from their own terminal.
- **What it decides:**
  - The proof's provider is Claude (V42's AI2), through the owner's own key with a $20 a month limit set at the provider. The owner creates the key and sets it as the Worker's secret from their own terminal. It never goes in the repository or a chat.
  - The boss counts as inside the team for the demo, so the doctor's check (AI7) is needed only before anyone else uses it. The public still gets the chatbot only after the doctor and the privacy officer agree (V42).
  - "New design", in the boss's request for the showing, meant My Care V3's designs, shown as a private walkthrough. They aren't built.
- **As released:**
  - Deployed switched off on 9 Dec 2026 at 04:35, Worker version 368cc59a, on its own workers.dev address. `/health` reports build 13cac22.
  - On GitHub, `build/24-chat-proof` is a85600a (pushed 11 Dec 2026): the same 7 commits rebuilt so that no line in their history names the owner. Its tree is identical to 13cac22's, so the deployed build and the pushed code are the same files.
- **What it doesn't decide:**
  - any other provider, each of which needs the owner's OK (V42);
  - V42's 20 questions per visitor per day, which the deployed build doesn't have yet; it ships only on the owner's yes;
  - switching the chatbot on for anything beyond the paid check above.

### R7. The V1.3.0 release ships the strings that wait on the clinical review (release key [review])
- **The question** (Acc Admin, 7 Dec 2026, about 23:54): "Ship both TB updates: "Yes, ship both", "Only V1.2.0", or "Not yet"?"
  - For V1.3.0 it said: "A yes covers three things: the push to GitHub's main branch; making the site live; again accepting that the doctor-review texts aren't reviewed yet, as for V1.1.0."
  - It said the map ships exactly as the screens show, with three choices the lead left as they are: "a town's pin shows a count from 10 places up; the Home page stays as it is; Metro Manila's pins stay as built."
- **The answer:** "Yes, ship both" (the owner, in Acc Admin's chat, 8 Dec 2026 at about 12:13).
- **What it decides:**
  - V1.3.0 (0636d6f: the clinic map, V39 and V40, and the website's words, V41) goes live with `--accept=review`, as R5 and R6 did. The map ships with the three choices as built.
  - [review] is the care stops' titles and texts for the x-ray, the test and the medicines, and 14 Learn strings, which wait for the doctor's review.
  - The same yes shipped V1.2.0, My care's pilot build, to the test version.
- **The record:** `docs/release-2026-12-08.md`.

## 7 December 2026 (owner, in chat with the lead)

The lead sent the owner's design chat every open question on 7 Dec 2026. Its answers came back the same day, with five board pictures for the map. The lead checked them against the data, the code and the live site, then asked the owner four questions. The answers below are the owner's.

### V40. The clinic map's open items: one teal for every pin, "In {town}", and the new lines' words
- **The question** (the lead, 7 Dec 2026): the design chat's map answers for V1.3.0, "one teal colour for every pin", "In {town}" on rows in the typed town, "in {town}" under a clinic's name, the list note's corrected ending, its Filipino drafts and a caption on the Data page's chart. Use them?
  - The one disagreement: the design chat would drop the footer's credit for the town boundaries. The lead would keep it.
  - The answers: "Yes, keep the credit", "Yes, drop the credit" and "Not yet". The lead recommended keeping the credit.
- **The owner's answer:** "Yes, keep the credit" (7 Dec 2026, by 16:45). It answers V39's open items: the boards, "your town" after Use my location, the amber and the Data page's chart.
- **The pins:**
  - One colour for every town: teal #0F6B68, with a white outline of about 1.5 px.
  - No amber and no legend. Only 5 of the 1,256 towns have private clinics only (9 clinics), and every row already says government or private.
  - The count sits inside the bigger pins, as the prototype draws it. The person's own dot shows after "Use my location".
- **Your town first:**
  - With a typed town, its clinics come first, each labelled "In {town}" before today's sector words. Rows in other towns keep their distance.
  - After "Use my location", every row keeps its distance, and none says "In {town}".
- **The place page:**
  - Under the name: today's sector words, then "in {town}".
  - The Region row shows DOH's name.
- **Directions:**
  - Always the clinic's name and address, never the pin.
  - Today's three buttons and "Copy address for Sakay.ph" stay.
  - The boards' buttons, their boundary background and the town outline aren't built.
- **The footer:** it keeps "Clinic positions: © OpenStreetMap contributors" and adds the boundaries' credit.
  - This is the owner's choice over the design chat's.
  - Every clinic's town, and 216 of the town points, come from the boundaries, whose licence (CC BY-IGO) asks for credit.
- **The Data page's chart** keeps today's grouping, plus a second caption line. Its region totals differ from the map's DOH regions: Western Visayas is 133 on the chart and 98 on the map.
- **Not in this release:**
  - search by street and barangay, which would also match streets named after towns and provinces;
  - "your town" from the phone's location, which needs the town boundaries on the phone.
- **The words, English / Filipino:**
  - **Sources:** the English is the design chat's and V39's package's. The Filipino is the design chat's drafts unless marked as the lead's.
  - **FIL-REVIEW:** every Filipino line below. For the reviewer: "bayan" must cover cities too, and "una ang nasa bayan o lungsod mo" is the longer form.
  - **The count line:**
    - "{n} places" / "{n} lugar", in place of the pack's "{n} centers" (pack :460);
    - "1 place" / "1 lugar";
    - when a typed town comes first: "your town first" / "una ang bayan mo".
  - **A row in the typed town:** "In {town}" / "Sa {town}".
  - **Other rows:** "about {km} away" / "mga {km} ang layo". The site's {km} carries its unit, so the design chat's "about {km} km away" drops one "km".
  - **The place page, after the sector words:** "in {town}" / "sa {town}".
  - **The list note:** "A service shows as available only when it is confirmed. Each place is pinned inside its town or city, not at its address, so distances are to the town, not to the clinic." / "Lumalabas lang na mayroon ang serbisyo kapag kumpirmado ito. Ang pin ng bawat lugar ay nasa loob ng bayan o lungsod nito, hindi sa mismong address. Kaya ang layo ay hanggang sa bayan, hindi hanggang sa klinika."
    - Today's first sentence is kept in both languages.
    - The design chat corrected its own ending, "so distances are between towns", which is wrong after Use my location.
  - **The place page's note:** "Facility details come from PhilHealth. The pin sits inside {town}, not at the clinic's address. If a number doesn't work, contact your city or municipal health office." / "Galing sa PhilHealth ang detalye ng mga pasilidad. Nasa loob ng {town} ang pin, hindi sa mismong address ng klinika. Kung hindi gumagana ang numero, makipag-ugnayan sa inyong city o municipal health office."
    - The pack's two sentences (pack :467), with the package's sentence between them.
  - **The footer:** "Map: boundaries from NAMRIA and PSA (OCHA COD-AB)" / "Mapa: mga hangganan mula sa NAMRIA at PSA (OCHA COD-AB)". The Filipino is the lead's.
  - **The Data page's caption:** "Regions here are as PhilHealth groups them. Find TB care uses DOH's regions, so some counts differ." / "Ang mga rehiyon dito ay ayon sa pagpapangkat ng PhilHealth. Mga rehiyon ng DOH ang gamit sa Hanapin ang gamutan, kaya iba ang ilang bilang."

### V41. The passed-date note says only what the list shows, and the website's out-of-date words are fixed
- **The first question** (the lead, 7 Dec 2026): the live note tells people to "check by phone that the clinic renewed its accreditation". The design chat suggests stating only the facts. Change it?
  - The answers: "Change it" and "Keep today's note". The lead recommended changing it.
- **The owner's answer:** "Change it" (7 Dec 2026, by 16:45).
  - It replaces V39's words, which the owner had kept on 6 Dec. V39's rule for when the note shows stays.
  - Why: 1,543 of the 1,621 clinics whose dates end by 31 Dec 2026 are government clinics. Whether a passed date matters to a patient is for the doctor or the TB programme to say.
- **The second question** (the lead, 7 Dec 2026): fix the live website's words as the design chat suggests?
  - That covers About's and the Data page's out-of-date lines, About's opening without the outcome claim, the WHO and PhilHealth source lines, the version on About, and the browser bar matching the header.
  - The answers: "Yes, all of them", "Only the out-of-date lines" and "Not now". The lead recommended all of them.
- **The owner's answer:** "Yes, all of them" (7 Dec 2026, by 16:45). The design chat isn't a lawyer, so the owner's yes confirms the source lines' wording.
- **The words, English / Filipino:**
  - **Sources:** the English is the design chat's. The Filipino is the design chat's drafts unless marked.
  - **FIL-REVIEW:** every Filipino line below.
  - **The passed-date note:** "PhilHealth's list of 30 September 2026 shows this clinic accredited until {date}. We have not loaded a newer list yet. Call before you go." / "Ayon sa listahan ng PhilHealth noong 30 Setyembre 2026, accredited ang klinikang ito hanggang {date}. Wala pa kaming mas bagong listahan. Tumawag bago pumunta."
  - **About, "Data and updates":** "Data last updated {date}. WHO published the Global Tuberculosis Report 2026 on 12 November 2026. This site still shows the 2025 report, which covers 2024. PhilHealth updates its TB-DOTS list regularly. Ours is from PhilHealth's list of {listDate}." / "Huling update ng datos: {date}. Inilabas ng WHO ang Global Tuberculosis Report 2026 noong 12 Nobyembre 2026. Ang nasa site na ito ay mula pa sa 2025 report, na sumasaklaw sa 2024. Regular na ina-update ng PhilHealth ang TB-DOTS list nito. Ang sa amin ay mula sa listahan ng PhilHealth noong {listDate}."
    - The first sentence is today's.
    - The lead checked WHO's date on WHO's pages on 7 Dec 2026.
  - **The Data page's method line:** "WHO re-estimates the whole time series every year. WHO published the Global Tuberculosis Report 2026 on 12 November 2026. This site still shows the 2025 report, which covers 2024." / "Taon-taon, muling tinatantiya ng WHO ang buong serye. Inilabas ng WHO ang Global Tuberculosis Report 2026 noong 12 Nobyembre 2026. Ang nasa site na ito ay mula pa sa 2025 report, na sumasaklaw sa 2024."
    - The pack's first sentence (pack :507 and :513), then About's two sentences, which are the lead's choice.
  - **About's opening:** "TB PH is a TB awareness project by Amazing Research Labs, a team of researchers and data scientists. We turn public TB data into clear information about TB, testing and where to get care." / "Ang TB PH ay proyekto para sa kamalayan sa TB ng Amazing Research Labs, isang pangkat ng mga mananaliksik at data scientist. Ginagawa naming malinaw na impormasyon ang pampublikong datos tungkol sa TB, sa pagsusuri, at kung saan puwedeng magpagamot."
    - This replaces A2's second sentence, with no outcome claim (MC21 and MC22).
  - **The sources, on About and the Data page:**
    - "TB figures: WHO, Global Tuberculosis Programme data, {year}, accessed {date}. The Philippines reported the country's data to WHO. WHO does not endorse this site." / "Mga bilang sa TB: WHO, Global Tuberculosis Programme data, {year}, kinuha noong {date}. Ang Pilipinas ang nag-ulat ng datos ng bansa sa WHO. Hindi ineendorso ng WHO ang site na ito."
    - "Clinic list: PhilHealth, List of Accredited TB DOTS Clinics, as of {listDate}. This site is not run by PhilHealth." / "Listahan ng klinika: PhilHealth, List of Accredited TB DOTS Clinics, hanggang {listDate}. Hindi PhilHealth ang nagpapatakbo ng site na ito."
    - The design chat's "{list date}" is written {listDate}, since the code's placeholders are one word.
  - **The version, on About:** "Version {v}" / "Bersyon {v}". My care's version line comes after the pilot's freeze.
- **The browser bar (DES1):**
  - The theme-color metas take the header's colour at the top of the page, which the lead measured on the live site: #FFFFFF in light and #161618 in dark.
  - They were #DCE6E5 and #13272C.
  - The installed app keeps #F1F3F4.
- **Version tags:** each release gets a git tag with its number. v1.0.0 is 9e48e7c, and v1.1.0 is c6d85a7.
- **How it ships:** on its own branch from this record. It goes out with V1.3.0, or alone as V1.1.1 if the map drops.

### V42. The rest of the design chat's answers of 7 December
- **The question** (the lead, 7 Dec 2026): the rest of the design chat's answers match the lead's picks, with small additions. Take them as the owner's decisions? Patient lines still go to the doctor, and the chatbot gets no service or key without the owner's separate OK.
  - The answers: "Yes, take them" and "I'll read the list first".
- **The owner's answer:** "Yes, take them" (7 Dec 2026, by 16:45).
- **The website:**
  - "TB PH" stays until the stakeholders choose a name (WEB1).
  - Sakay.ph keeps "Copy address for Sakay.ph" (WEB3). Sakay.ph's links take coordinates only, and the pins are town centres. Their format stays [VERIFY] until someone taps a test link on a phone.
  - The seven wording overrides in `docs/copy-overrides.md` stay as they are (WEB4).
- **The pilot** (made-up records only):
  - **The testers** play the patients, each with a made-up number in My care (PIL1).
    - Their own numbers go on a paper tester list that the clinic lead keeps.
    - The list never goes in the repository or a chat, and it's destroyed after the report.
  - **Sharing:** each test patient shares with one health worker and a fixed backup (PIL2).
  - **The runbook's nine proposals:** yes to all (PIL3), plus two more:
    - medicine labels that look made up, like "Test medicine A", with no real drug names or doses;
    - one plain phrase, agreed by the clinic, that means "this is real, not the rehearsal".
  - **Cover:** both names every calendar day. How often anyone checks stays with the doctor (PIL4).
  - **The rehearsals** (PIL5):
    - The usability test and the in-hours rehearsal run on the frozen build, Thu 10 to Mon 14 Dec.
    - The after-hours and "first health worker away" rehearsals may run in the pilot's first week.
    - They involve one or two of the clinic's health workers and three or four staff or volunteers as patients, at least one of them not at ease with phones, in Filipino.
  - **The counts** (PIL6):
    - A failed save is an attempt where the entry wasn't stored.
    - An entry is one saved item of any kind, counted at its first save.
    - A correction is any later edit or removal, counted per change.
    - Testers' codes run T01, T02 and so on. Who keeps their key is the privacy officer's call.
  - **The health worker's line on removing a note** becomes, before real records and not in V1.2.0 (PIL7): "This removes the note from the patient's screens. It stays in the record the patient can download, marked as removed. You can't undo this."
    - It replaces MC20's English. The download keeps a removed visit or result with the time it was removed.
    - The design chat's Filipino draft lacks "marked as removed", so the Filipino waits for the reviewer.
  - **The Filipino:** "Taglish, gaya ng usapan sa clinic" describes the Filipino used. It isn't a third language (PIL9).
  - **The test accounts for 13 to 15 Dec:** two patients and two health workers, with made-up numbers (HO4). The owner creates them.
- **The chatbot** (AI1, AI3 to AI6, AI8 to AI12):
  - "Finetune" means writing and testing the instructions, the approved content and the example questions, which work on any provider.
  - Sat 12 Dec brings a demo on made-up questions, not public. The public gets it only after the doctor and the privacy officer agree.
  - It lives on its own page or app, outside My care and the pilot.
  - **Quote mode:** the model returns an approved passage's ID or "none", and the page prints that passage from the repository. The page says "An AI picks which approved text answers your question. It does not write the answer." / "AI ang pumipili kung aling aprubadong teksto ang sasagot sa tanong mo. Hindi ito ang sumusulat ng sagot." (FIL-REVIEW)
  - **Data:** made-up questions only, and no conversations stored, until the privacy officer agrees.
  - **Languages:** English and Filipino, with Taglish and texting shortcuts in the test set.
  - **Saturday's "done":**
    - a test set with each question's expected passage;
    - a scorer;
    - one score per provider tried;
    - a demo behind a login or an unlisted address, with a kill switch.
  - **Limits to start:** $20 a month at the provider, 20 questions per visitor per day and 300 characters per question.
  - **Keys:** one per environment, each with its own spend limit. The owner creates them.
  - **Still open:** the owner's OK for an outside AI service, the provider (AI2) and the doctor (AI7). Nothing is built, keyed or sent until then.
- **The phone apps** (next phase, APP1 to APP3):
  - one store app, the patient app from My care V3;
  - after the pilot reports;
  - on the same Worker and database;
  - under the organisation's store accounts, with a D-U-N-S number.
- **The handover** (HO3, HO5, HO9, HO10):
  - an "if something breaks" page comes first, and the pack goes out as a PDF too;
  - the final owner is named before any store account or chatbot key;
  - the geocoder is rarely called: the town points are kept, only new towns are looked up, and OpenStreetMap's rules apply;
  - a second way to release: the token in an environment variable, for one terminal session.
- **My care V3's demo clinic** (NX28): the design chat renames it in the V3 design files to a name no listed clinic has.

### What this changes in earlier records
- **V39:**
  - its open items are answered (V40);
  - the passed-date note's words are replaced (V41).
- **A2:** About's opening loses its outcome claim (V41).
- **Overridden pack lines:** :460, the count (V40); :467, the place page's note (V40); :507 and :513, the Data page's method line (V41).
- **MC20:** its English for removing a note is replaced before real records (V42).

## 7 December 2026, earlier (owner, in Acc Admin's chat)

### R6. The V1.1.0 release ships the strings that wait on the clinical review (release key [review])
- **The question** (Acc Admin, 7 Dec 2026): "Release TB V1.1.0 to the live site now, accepting [review] again?"
- **The answer:** "Yes, release V1.1.0" (the owner, in Acc Admin's chat, about 15:37).
- **What it decides:**
  - V1.1.0 (c6d85a7: the calm colours, V38, and the passed-date note, V39) goes live with `--accept=review`, as R5 did.
  - [review] is the care stops' titles and texts for the x-ray, the test and the medicines, and 14 Learn strings, which wait for the doctor's review.
- **The record:** `docs/release-2026-12-07.md`.

## 6 December 2026 (owner, in chat with the lead)

### V39. The clinic map (v3.5): one pin per town, your town first, DOH's region names, and the passed-date note
- **Where it comes from:**
  - A package from the owner's design chat, sent to the lead on 6 Dec 2026 with no words of the owner's own. It holds a builder's prompt, a prototype page, and the TB PH masterlist's tabs as data.
  - Then the masterlist itself, which holds public data only.
- **The question** (the lead, 6 Dec 2026): "When should the JR build the new clinic map?", with the answers "After the freeze" and "Right after colours". The lead recommended after the freeze.
- **The owner's answer:** "Right after colours" (6 Dec 2026, by 00:57).
- **The second question** (the lead, 6 Dec 2026): "Where should each town's pin sit?", with the answers "Town centres" and "As designed".
  - The lead recommended town centres. The package's points sit deep inside each town, so for big towns they land far from where people are: Puerto Princesa's clinics land 48 km from the city proper.
- **The owner's answer:** "Town centres" (6 Dec 2026, by 01:44).
- **The third question** (the lead, 6 Dec 2026): "From 1 Jan, keep the passed-date note as designed until PhilHealth's next list?", with the answers "Yes, keep it" and "Ask my agent".
  - From 1 January, 1,621 of the 2,097 clinics pass their accreditation date.
  - The lead recommended keeping it: the note is accurate and tells people to call.
- **The owner's answer:** "Yes, keep it" (6 Dec 2026, by 01:47).
  - The note stays accurate without a newer list, since it says the list is from 30 September 2026.
  - It uses the page's normal note style, not red (V38).
- **What the package's prompt says:**
  - the Find TB care pages only: every other page, its sections and their order, and the graphs stay as they are;
  - the same 2,097 clinics, from PhilHealth's list of 30 September 2026, with region names as DOH's NHFR files give them;
  - each clinic at a point inside its town or city, not at its address, with one pin per town showing its count. The pin is teal when the town has a government clinic and amber when it has private clinics only;
  - the person's own town first, then other towns by distance between town points;
  - new notes on the list and the place page, a note when a clinic's accreditation date has passed, and a map credit for the boundaries (NAMRIA and PSA, through OCHA COD-AB);
  - services stay "Call to confirm" until confirmed;
  - pins by patient numbers behind a flag, off; a barangay map later.
- **Lead's notes** (defaults, not the owner's decisions):
  - **Town points** (the owner's choice): each town's point is today's town centre where it falls inside the matched town, for 1,040 of the 1,256 towns with a clinic; elsewhere it is the package's point. Every point is inside its town.
  - Today's map stays (Leaflet on OpenStreetMap, Q5), with the town pins as a layer, as the prompt allows. No new outside service.
  - Directions keep today's three buttons and "Copy address for Sakay.ph", searching by the clinic's name and address.
  - No emails: `prepare-data` drops them by design. Every place id stays (Q6). The Data page's chart keeps today's grouping.
  - The patient options and the barangay map aren't built. Real counts need a data-sharing approval, the privacy officer's threshold and a place to keep real data first.
  - New lines are drafted in Filipino and flagged FIL-REVIEW, unless the design chat sends them.
  - **Open:** the design boards; "your town" after Use my location; the amber; the Data page's chart.
  - **When:** right after the colours batch. The pilot's work comes first whenever both are waiting. The owner sees it in light and dark, in English and Filipino, before any release, and a release waits for the owner's yes.
  - **7 Dec 2026:** the owner set TB Health to finish by Sat 12 Dec (in Acc Admin's chat, about 12:20). The passed-date note is built first, on its own, since it keeps the list honest once nobody updates it. The rest of the map (about 3 to 5 builder-days) waits for the owner's word, and is cut if it can't fit.
- **The fourth question** (the lead, 7 Dec 2026): "Build the rest of the clinic map, with checkpoints that drop it if it slips?", with the answers "Yes, build it" and "Keep it cut".
- **The owner's answer:** "Yes, build it" (7 Dec 2026, by 14:49).
  - The checkpoints: Part 1 by Wed 9 Dec at night, and both parts by Thu 10 Dec at night. Then come the lead's review, the owner's look and a release on Fri 11 Dec.
  - A missed checkpoint drops the rest of the map. The passed-date note goes out either way.
  - Later that day the owner moved the finish to Fri 11 Dec (in chat with the lead, by 15:10).
- **The note's words** (the place page, under "Accreditation until"):
  - the package's English, which the owner kept: "This date has passed. The list is from 30 September 2026, so check by phone that the clinic renewed its accreditation."
  - the lead's Filipino, FIL-REVIEW: "Lumipas na ang petsang ito. Update noong 30 Setyembre 2026 ang listahan, kaya tumawag muna para kumpirmahin kung na-renew ng clinic ang accreditation nito."

### What this changes in earlier records
- **Q12 (lapsed accreditations) and D24 (shown as listed until Q12):** Q12 is answered. A clinic whose accreditation date has passed shows the note, which the package's prompt supplied and the owner kept ("Yes, keep it"). D24 is replaced.
- **Q8 (the footer's credit for clinic positions)** and **the owner's decision of 4 Nov 2026 (a city at the mean of its clinics' pins):** unchanged until the town points are built. Then the footer keeps "Clinic positions: © OpenStreetMap contributors" and adds "Map: boundaries from NAMRIA and PSA (OCHA COD-AB)", and every clinic in a town shares the town's point.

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
