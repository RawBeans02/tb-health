# Phase F, part 1: what runs locally before the Cloudflare setup (My care)

> Written 24 Nov 2026 by the lead. Read at b232458 on `build/18-my-care-e`. Phase F is the full test plan (`docs/MY-CARE-PLAN.md` section 8), the device checks and the drills (section 10). This part lists what the build Mac can run now, with made-up data only, before the alpha exists on Cloudflare. Sections 2 to 4 list what waits.

## TL;DR

- **Runs now, on this Mac:**
  - every suite that exists, on the final commit (1.1);
  - eight gaps in section 8 that need new tests (1.2);
  - two drills rehearsed on a local database (1.3).
- **Waits for the Cloudflare setup:** the checks on the alpha (8.5) and the retention job's cron (section 2).
- **Waits for real phones:** section 8.6 (section 3).
- **Waits for people:** the doctor, the Filipino review and the DPO (section 4).
- **How every run goes:**
  - through the guard (`GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh …`), on Node 22 after `nvm use`;
  - Vitest with `--maxWorkers=1`, in batches;
  - browser tests file by file;
  - no GitHub Actions (V21);
  - made-up data only.

## 1. Runs locally now

### 1.1 The suites that exist, on the final commit

| # | What | How | Done when |
|---|---|---|---|
| L1 | Unit tests, the access matrix among them | `npx vitest run --maxWorkers=1` in three batches: `tests/unit/care/`, then the other files in two halves | All pass (4051 at F1: 209, 353 and 3489) |
| L2 | Types | `npm run check`; the Worker's `tsc` | 0 errors, 0 warnings |
| L3 | The API | `bash tests/api/run.sh`: the real Worker on a fresh local D1, migrations 0001 to 0007. Then again with `API_PIN_COST=library` | All pass (64 at E5b), and T10's log scan is clean |
| L4 | Browser tests, My care | One build with the alpha's switches, as `scripts/test-care.mjs` makes it. Then each file in `tests/e2e/care/` on its own, then the plain sample again | All pass (84 at F0) |
| L5 | Browser tests, the public site | The `chromium` and `webkit` projects file by file, then `pwa`, `no-check`, `iphone` and `pixel` | All pass |
| L6 | The public site unchanged | A build with `TBPH_CARE` unset and production's switches, compared with the same build of the live commit | No difference |
| L7 | The release gate | `launch-check` against a care build | It blocks: My care never ships on Pages (8.4) |

### 1.2 Gaps in section 8: new tests

| # | Gap | Plan | Done when |
|---|---|---|---|
| G1 | WebKit. Section 8.4 says Chromium and WebKit, but the `care` project runs Chromium only | A second care project on Desktop Safari. The scanner's tests stay on Chromium, which has the fake camera | Every care file passes on WebKit, or each skip says why. **Done:**<br>- The `care-webkit` project, file by file, the largest in five groups: 83 pass and 5 skip.<br>- The skips: the 2 live-camera tests (WebKit has no fake camera), and the 3 service-worker tests (in WebKit, Playwright can't route a service worker's own requests).<br>- **Found and fixed:** Safari, and iOS on a tap, don't focus a clicked button. So a sheet gave focus back to whatever had it before, or to nothing: VoiceOver would jump to the top. `FormSheet` now notes the control pressed. And the keyboard test uses Option+Tab, as Safari needs.<br>- **Found, for the public site:**<br>  - offline, WebKit asks the public service worker for the manifest, which it hasn't saved. It shows as console errors only;<br>  - now and then, Chromium skips a page transition (global.css's `@view-transition`) on a quick navigation, such as after a log-in, and throws an uncaught error. In the tests the page still arrives, without the fade; a real browser wasn't checked. It failed two of today's runs, on a sign-up and on a log-in. `tests/e2e/fixtures.ts` now ignores that one message. |
| G2 | Phone settings | The iPhone and Pixel profiles on a small `@phone` care set: log in, the record, a sheet with Save in view. They're emulated, so 8.6 still stands | Passes on both. **Done:**<br>- The `care-iphone` and `care-pixel` projects run the 10 `@phone` tests: logging in, the record, marking a dose, How I feel with Save in view at 390 and 320 wide, a health worker's log-in, the one-pane list at 390 and 320, and each sheet with Save in view.<br>- 10 of 10 on both, before and after G1's and G8's fixes.<br>- `npm run test:care -- --project=…` runs any of them. |
| G3 | Privacy on care pages (8.4) | Watch every request the care tests make, not only the stubbed `/api/v1` ones. No request leaves the origin, and no URL holds a phone number, code, PIN or record value | One check in the care fixture that fails on either. **Done:**<br>- `tests/e2e/care/fixtures.ts` runs on every care test. It also stops a request to another origin before it leaves the machine, and it reads history changes too.<br>- Proof: the 84 care tests pass with it. Five planted leaks each failed it (another origin, a phone number in a history change, a PIN, a code, "Sample" text in a fragment), and a clean history change passed.<br>- Cache Storage and the storage keys were already checked (`care.spec.ts`, `patients.spec.ts`). |
| G4 | The free plan's reads (8.2) | Seed 200 made-up patients for one health worker. Record the rows the patient list reads, from D1's `meta` (check first that local mode fills `rows_read`) | The number recorded in the plan, against 2.3's budget. **Done (JR):**<br>- `tests/api/list-reads.test.ts` reads D1's own rows-read figure from Wrangler's local trace store. Its attributes are SQLite JSONB, read with `json_extract`.<br>- The figure is checked against counts known exactly: 1,501 and 11,501.<br>- One load of the list, local (8.5 confirms it on the alpha): about 3,376 rows read at 50 patients and 13,511 at 200. The same figure with 200 more patients shared with another worker, so the indexes are used.<br>- The test's ceiling is 100 rows a patient plus 500. Against 2.3's 5 million rows a day, the measured figure allows about 370 loads a day of a 200-patient list.<br>- The figure moves a little with the hour, since the made-up history stops at "now". |
| G5 | A D1 round trip (8.2) | Export a seeded local D1 and import it into an empty one: Wrangler's `d1 export --local`, then `d1 execute --local --file` | The same rows in every table. **Done (JR):** `tests/api/roundtrip.test.ts`. A seeded local D1 is exported, then imported into an empty one. In both: the same 31 tables, all non-empty, with every row and type, the indexes, the audit log's append-only trigger and its next id. |
| G6 | The retention job on a running Worker (RUNBOOK 9.1) | Start the local Worker with Wrangler's `--test-scheduled` and call its `/__scheduled` route, against a seeded local D1 | It deletes what `tests/unit/care/retention.test.ts` expects and writes its one audit row. With production's settings it refuses while the periods are placeholders. **Done (JR):** `tests/api/scheduled/`, on a running Worker (`--test-scheduled`, `/__scheduled`), each on its own local D1.<br>- Local settings: 6 of 6. It deletes and keeps as the unit tests expect, and writes one `retention_purge` row.<br>- Production's settings: 3 of 3. It logs exactly `retention_placeholders`, and deletes nothing.<br>- The 25-a-run cap and a logged `erase_failed` stay with the unit tests. |
| G7 | The threats in section 7.4 | A table: each T number, its test, or why it has none | No T number without a line. **Done:**<br>- `docs/MY-CARE-THREAT-TESTS.md`, held to the plan by `tests/unit/care/threats.test.ts`, both ways, with the cited files and titles checked too.<br>- Proof: it passes, and it failed on a planted missing threat, an extra one, a bad status and a wrong title.<br>- 15 tested and 7 in part (T13 since G5); T16 and T25 wait for a drill or decisions; T21 and T26 say why there's none.<br>- Found: nothing audits the Worker's own packages (T22). |
| G8 | Worst-case data, as the public site has `build:worst` | In the care fixture: long names and notes, 200 patients, Filipino at 320px | No overflow or cut-off text, and axe is clean. **Done:**<br>- `tests/e2e/care/worst.spec.ts`: the longest text the API takes in every field shown, words and names that can't break, and 200 patients, at 320px in Filipino and English. It runs the public pass's probes and axe, on Chromium and WebKit: 4 of 4 on each.<br>- **Found and fixed:**<br>  - a word that can't break, such as a pasted place name, widened a record's entry past the screen, its name and notes with it;<br>  - in Filipino, a new patient's status ("Hindi pa nagsisimula ng gamutan") left the name 5px at 320px, one letter a line, even for short names. The status now takes at most 45% of the row, and wraps;<br>  - on WebKit, a long name in the greeting, in the account page's signed-in line or in a question's line made the page scroll sideways. They now wrap anywhere. |

### 1.3 Drills, rehearsed on a local database

| # | Drill | The local part | What waits for production |
|---|---|---|---|
| D1 | Restore (RUNBOOK 6) | On a local D1, with a made-up timeline: list the deletions and retractions after a restore point, re-apply them, and check the result. **Done (JR):**<br>- Section 6 was followed by hand: 24 of 24 checks hold after re-applying. A control without re-applying passes 4 of 24.<br>- Section 6 now has the SQL.<br>- Open:<br>  - whether audit rows a restore removes go back (the lead's call: yes, with the planned `scripts/care-reapply.mjs`);<br>  - a re-applied deletion's sign-in guard waits for the retention job;<br>  - T20's timing after a re-applied PIN reset is unchecked;<br>  - an account made after the restore point can't be found by hand;<br>  - the `--remote` forms are unverified. | Time Travel itself, on production's empty database (9.3) |
| D2 | Breach (RUNBOOK 7) | A timed run through the steps on paper, marking each contact that's still open, such as the DPO's. **Done on paper:** see below | The real drill, on production (9.3) |

**D2, on paper (the lead, 24 Nov, 20:20:03 to 20:20:54 by `date`).** That time is for reading the steps through, not for how long people would take: the timed run with people is the drill on the alpha (9.3). Two made-up incidents went through RUNBOOK 7.

- **A tablet left signed in as a health worker, reported lost.**
  - Containment needs no deploy: suspending the worker ends their sessions at once (`worker/routes/admin.ts`). The runbook didn't say so, and treated the kill switch as the first step.
  - Assessing needed queries the runbook didn't have: what the account did since it went missing (its `record_viewed` rows), and whose records it could open (its live shares). They are now in step 3, ids and times only.
  - Notice: on the alpha, the owner decides, and made-up data means a record only. In production it needs the DPO, who isn't named yet.
- **The alpha's token, seen in a screenshot.**
  - The token can edit D1, so D1 counts as leaked: every session ends, and `BETTER_AUTH_SECRET` is rotated.
  - Checking what the token did, in the account's audit log, wasn't a step. It is now (where the dashboard shows it is unverified).
  - The kill switch needs a deploy, and a deploy needs a built release folder: without one, a release comes first, and its build can wait for the guard. Wrangler 4.151.3 has `deploy --var`, so `--var CARE_API:off` from the last release folder is the fast way, if that folder is kept (unverified against the alpha).
- **Still open** (now listed in RUNBOOK 11):
  - the DPO, the incident lead and the breach team;
  - counsel, for the 72 hours;
  - how a notice reaches the National Privacy Commission;
  - the notice templates, which step 5 sent to section 11, but section 11 didn't list;
  - whom testers tell.
- **The incident log** now lists what it holds.

### 1.4 Optional: a simulator

Safari on an iPhone simulator and an iPad simulator, against the local build. It covers:
- the sheet's swipe;
- the centred card from 45em;
- the reminder's time picker;
- VoiceOver's basics.

It narrows 8.6; it doesn't replace it.

## 2. Waits for the Cloudflare setup (the alpha)

**Prepared, 25 Nov (the lead):** the pieces RUNBOOK 3 and 4 named but nothing had built:
- `scripts/care-config.mjs` writes the alpha's Wrangler config into the git-ignored `deploy/`. Its test is `tests/unit/care/care-config.test.ts`.
- `scripts/care-admin.mjs` stands in for the admin page through the API: the admin's first PIN, the allow-list, invitations and verification. It asks for the PIN and the test code without echo. Its test, `tests/api/care-admin.test.ts`, runs against the local Worker.
- RUNBOOK 2.1, 3, 4 and 9 now match what exists:
  - the workers.dev address first;
  - deploy, then the secrets;
  - the test code in its own Keychain item;
  - a smoke pass before testers are told;
  - no care mode in `post-deploy-check`, and no wipe job yet.

**Rehearsed on this Mac with that exact config,** made-up ids and a local D1:
- a dry-run deploy;
- the pages from the assets with their `_headers` (the CSP among them), and the 404 pages;
- the API's own headers;
- the admin's first PIN and a tester on the allow-list;
- the tester's sign-up, record, log-out and log-in.

All passed, and the Worker's log held no number, PIN or code. `ENVIRONMENT=alpha` over https runs only on Cloudflare: that is RUNBOOK 3's smoke pass, step 14.


- **8.5's checks:** `post-deploy-check` in care mode, and the sign-in CPU time from Cloudflare's metrics.
- **The cron:** the retention job's `0 18 * * *`, in the alpha's config (RUNBOOK 9.1).
- **The API suite and the access matrix,** run against the alpha.

## 3. Waits for real phones (8.6)

- installing the app;
- scanning a QR with Chrome on Android and Safari on an iPhone;
- the swipe, Android's Back gesture and a tablet's centred card;
- VoiceOver and TalkBack;
- the reminder's time picker;
- a phone shared by two people;
- SMS code autofill, which needs production SMS;
- the patient list's speed on a low-end Android phone.

## 4. Waits for people

- **The doctor:** a review of every [REVIEW] item (section 12), before anything clinical ships.
- **The Filipino review:** MC1 to MC9.
- **The DPO (decision 5):**
  - the privacy notice (W33);
  - the consent wording (W34);
  - the retention periods;
  - EQ2.
- **Decisions 1 and 9:** the SMS provider, and the handover.

## 5. Order and proof

1. L1 to L7 on the final commit.
2. G3, G1 and G2: they change the care fixture and the config.
3. G4 to G6: the local Worker.
4. G7 and G8.
5. The drills.

Each new test is its own commit, publishable (no names or paths), with its proof added to this file's tables.
