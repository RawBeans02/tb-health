# Phase D build plan: sharing, the health worker's view and the rule (My care)

> Written 23 Nov 2026 by a read-only planning pass, from four read-only maps of the sources: the design (`d-map-design.md`), the plan and decisions (`d-map-plan.md`), the code (`d-map-code.md`) and the copy (`d-map-copy.md`). The maps stayed in JR's session scratchpad. The plan cites the sources directly. Status and the lead's answers: `_handoff/JR-MY-CARE.md`.

This plan was read at `799800c` on `build/18-my-care` (phase C's end, JR:419), with three uncommitted edits in the tree:
- care-3's 320px test in `tests/e2e/care/care.spec.ts:251-278`;
- open point 33 at P:1309;
- JR's notes.

While it was being written, three things landed:
- `90e5133`, D0 (care-3) in `care.css`, with that test;
- `f9bc638`, P:1309 and JR's notes;
- new uncommitted JR notes: the owner's go, and the lead's schedule at 18:22 (deadline Wednesday 25 Nov, 15:00) with a name scrub before the final commit.

Section 2's "Schedule and stop points" takes the schedule in. Line numbers in `care.css` after the sheet head have moved; this plan cites none.

It was made read-only: no repo file was edited or created, and no command ran beyond reads.

**Abbreviations**

| Short | File |
|---|---|
| P | `docs/MY-CARE-PLAN.md` (working tree: 13.33 is P:1309) |
| CP | `_handoff/JR-PHASE-C-PLAN.md` (its `P:` numbers are pinned to `fe94aca` and are stale) |
| JR | `_handoff/JR-MY-CARE.md` (working tree) |
| DR | `design/v8/Doctor.dc.html` (My patients) |
| MC | `design/v8/MyCare.dc.html` |
| AC | `design/v8/Account.dc.html` |
| CJ | `design/v8/tbph-care.js` |
| QR | `design/v8/tbph-qr.js` |
| SF | `design/v8/SiteFooter.dc.html` |
| H | `design/v8/HANDOFF.md` |
| R | `design/v8/README.md` |
| BP | `design/v8/design_handoff_tb_ph/reference/my-care-build-plan.md` |
| pack | `design/v8/design_handoff_tb_ph/reference/content-and-data-pack.md` |
| DEC | `docs/decisions.md` on this branch (MC1 to MC7) |
| DECm | `git show origin/main:docs/decisions.md` (V36, V37, R5) |
| RB | `docs/RUNBOOK.md` |
| RV | `_handoff/JR-MY-CARE-REVIEW.md` |
| 000n | `migrations/000n_*.sql` (at the repo root) |

In DR, an EN line *n* in DR:210-225 has its FIL twin at *n*+16. In MC, EN *n* in MC:301-319 has its FIL at *n*+19. In AC, EN *n* has its FIL at *n*+14. CJ's labels are EN CJ:15-18, FIL CJ:19-22.

**Re-read at the source,** wherever the plan leans on a map:
- P:1-20, :36-50, :95-180, :296-316, :490-530, :540-860, :893-1140, :1185-1310;
- JR in full; DEC:1-66; DECm:1-50;
- DR:25-26, :37-198, :209-250, :259-360; MC:66-76, :221-233, :278-284, :303, :315-317, :322, :334-336; AC:183-217; CJ:130-180, :198-205, :228-240; QR:1-12; SF:15, :63, :69; H:170, :204-217, :225, :250-287; R:37, :56, :61, :65;
- `worker/`: `access.ts`, `router.ts`, `routes/index.ts`, `routes/me.ts`, `routes/worker.ts`, `routes/admin.ts:45-70`, `db/people.ts`, `db/audit.ts`, `db/care.ts` (header, reads, writes), `crypto.ts`, `labels.ts`, `record.ts`, `validate.ts:9`, `:125-133`, `guard.ts` and `codes.ts` (exports);
- 0001:5, 0002:30-86, 0003, 0005:10-30 and :76-90;
- tests: `tests/api/helpers.ts`, `run.sh:105-120`, `vitest.config.ts`, `admin.test.ts:117-132`; `tests/unit/care/care-routes.test.ts:1-70`, `:225-262`, `router.test.ts:40-90`, `fakes.ts`, `sqlite.ts`, `hygiene.test.ts:15-60`; `tests/unit/care-pages.test.ts:35-90`, `care-assets.test.ts`, `parity.test.ts:60-116`; `tests/e2e/care/api.ts:12-20`, `:99`, `:114`;
- site: `src/content/types.ts`, `scripts/launch-check.mjs:60-66`, `care-assets.mjs:10-20`, `check-links.mjs:134-145`, `build-sw.mjs`, `serve-dist.mjs:60-101`, `astro.config.mjs:44-60`, `src/lib/headers.ts:1-20`, `care-paths.ts`, `sw-care-first.ts`, `src/lib/core/data.ts:7`, `facility.ts:13-16`, `MyCare.tsx:176-200`, `Account.tsx:180-202`, `:345-360`, `src/lib/care/limits.ts`, `package.json:29-40`, `worker/package.json`.

**Corrections to the maps:**
- **API test numbers (code map 3.1, "All nine are taken").** Number 0 is free. `phone(0)` is `+639000000000`, which `PHONE` accepts (`worker/validate.ts:9`), and no test uses it (grep of `tests/` and `scripts/`). It is the one new account phase D's API tests can make inside the `+63900000000n` pattern.
- **Serving `/care/patients` locally (code map 4.10).** By the code, the `! Permissions-Policy` line has no colon, so `serve-dist.mjs:75-76` makes a header named `! Permissions-Polic`, and `res.writeHead` (`:94`) would most likely throw on a name with a space. So the page probably can't be served at all, which is worse than a "junk header". Unverified: not run. D7 fixes the script.
- **A suspended worker logs in (copy map W38).** They can: `tests/api/admin.test.ts:125-127` logs a suspended worker in and reads `suspended: true` from `GET /worker`.
- **N4's line (design map 6.4).** N4 is at P:1228, not P:1288 (which is 13.12's last bullet).
- **The emergency line on My patients (copy map W36, "DR has none, DR:39-145").** DR mounts SiteFooter at DR:145, which carries "Emergency? Call 911." (SF:15, :63). DR has no in-page `safety` line, which is the design map's reading.
- **A QR library is a dependency, not a service (plan map Q13).** The lead's brief settles it: a new npm dependency is the lead's decision (4.1, DQ1).
- **`ui()` and Doctor's strings.** No map says so, but it matters: `ui(en, fil, file)` takes any file name (`src/content/types.ts:50-52`), and parity reads `proto:F` from `design/v8/F` (`parity.test.ts:91`). So Doctor's strings need no change to `types.ts`, which ships publicly (CP:1057).

---

## TL;DR

- **What phase D builds:**
  - sharing both ways: a patient types a health worker's code and sees who it is before sharing; a health worker types or scans a patient's one-time code;
  - the health worker's page, `/care/patients` (My patients): the list, the record, notes, stage, check-ins and answers;
  - the "needs a check-in" rule, on the server only;
  - the audit rows for all of it.
- **Order:**
  1. D0, care-3, is done (`90e5133`).
  2. Six Worker slices (D1 to D6) in `worker/`, `migrations/` and `tests/` only. None can change `dist/`.
  3. Five page slices (D7 to D11). Each must leave the public `dist/` and the gate's output unchanged, and proves it.
  4. Browser tests (D12), then records and the handover (D13).
- **The deadline** is Wednesday 25 Nov, 15:00, and no new slice starts after 12:00 (JR, the lead at 18:22). Section 2 has the stop points and what is cut first.
- **Send the lead now, in one batch:**
  - section 4.1's two decisions. DQ1, the QR library, blocks only D11. DQ2, the share preview step, blocks only D10's code sheet.
  - section 3.4's W items, grouped by the slice each opens. Those that are only error lines have `owner` slots meanwhile and block no slice.
  - section 4.2's defaults, for report.
- **D1 to D9 need nothing from the lead.** D10's card and Stop sharing don't either.
- **Until DQ1 or DQ2 is answered, nobody can make a share by hand in the UI.** D10's code sheet waits for DQ2, and the patient's code to show waits for D11 and DQ1. The routes, the tests and a worker's typed redeem of a code made through the API all work meanwhile. Answering either opens one way.
- **Every page slice proves four things:**
  - the public `dist/` is byte-identical to 9e48e7c's, built in the same folder;
  - the gate prints the same;
  - the root `npm test` and `npm run check` pass with only the root `node_modules`;
  - a care build stays within the budgets.
- **After phase D the builder may move on** (JR:431). D13 leaves JR with the state of every slice, every open item, and the commands to pick My care up again.

---

## 0. What binds every slice

**The go and its limits**
- The go: "Plan it as phase C was planned … Build on the plan's defaults (V36), and send the lead only what blocks a slice. Clinical items keep their [REVIEW] marks … New wording goes to the lead as W items" (JR:426).
- V36's defaults are the plan's "Recommended default" column for decisions 1 to 6 and N1 to N12 (DECm:33-35).
- **Still the owner's** (DECm:36-42): any Cloudflare resource, any push, an SMS or email provider, Workers Paid (N8), which Cloudflare account (N11), the DPO (decision 5) and the handover (decision 9). Phase D needs none of them.
- **The limits** (JR:130-142):
  - made-up data only, with numbers in the `+63900000000n` pattern (`tests/api/helpers.ts:29-30`);
  - local only: no Cloudflare resource, no `wrangler login`, no SMS or email, no new third-party service, no push;
  - no edits under `design/`.
- **Wording comes only from the design files, the pack, or the lead's decision entries** (MC1 to MC7, DEC:7-65). The builder writes no copy. Every gap is a W item (3.4).
- **[REVIEW] and [VERIFY] items stay open.** "Until the doctor answers, the build keeps the prototype's behaviour, marked [REVIEW], and nothing clinical ships" (P:1240).

**The public build and the gate** (JR:127, :142)
- With `TBPH_CARE` unset, `dist/` is byte-identical to 9e48e7c's, built in the same folder.
- The gate's verdict and output are the same as 9e48e7c's.
- On a fresh folder with only the root `node_modules`, the root `npm test` and `npm run check` pass (JR:84-87).
- Nothing under `tests/unit/` may load the account library (`tests/unit/care/hygiene.test.ts:31-40`).
- Check plus My care over the precache budget is recorded as P:1309 (13.33). No change in phase D (JR:428).

**Guarded jobs** (CLAUDE.md; JR:32)
- One at a time, each through `GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh`, on an 8 GB machine shared with another project's builders. Never clear `/tmp/kitamo-heavy.lock` (a path CLAUDE.md gives).
- **The Worker:**
  - `npx tsc -p worker/tsconfig.json` needs `( cd worker && npm ci --ignore-scripts )` once (JR:35);
  - the API suite: `GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh bash tests/api/run.sh` (JR:262). It last ran at 5cd563c, with 51 tests (JR:417).
- **The browser:** `GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh npm run test:care`. It builds the alpha-style sample, runs the `care` Playwright project, then rebuilds the plain sample (JR:371).

**The public `dist/` proof** (JR:333-337, :412-416)
- **Where:** the scratch worktree `same`, in the session scratchpad (`git worktree list` shows its path). It was detached at 799800c, and JR says to keep it for phase D.
- **How:** build 9e48e7c and the slice there, one after the other, with
  `env -u TBPH_CARE SITE_URL=https://tb-ph.pages.dev TBPH_PRODUCTION=true TBPH_CHECK=false GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh npm run build:sample`.
- **Pass:** 269 files and no line of `diff -r` (JR:413).
- **The gate:** `npm run launch-check` and `npm run release-check` print the same as at 9e48e7c. release-check exits 1 on the sample's two blocking items, review and sample (JR:414).
- **Saving a job:** the 9e48e7c `dist/` may be kept and reused while that folder's `node_modules` don't change. D11's install (if DQ1 is yes) changes them, so rebuild it then.

**The care build** (JR:337, :416)
- `TBPH_CARE=true TBPH_PRODUCTION= TBPH_CHECK=false SITE_URL=… npm run build:sample`.
- It passes `check-budgets` (60 KB of gzipped JS per page, `scripts/check-budgets.mjs:21`; 35.0 KB at most today), `check-links`, `check-dashes` and `build-sw`.
- The precache allows 61 entries (`scripts/build-sw.mjs:25`). The alpha is at 59 (JR:416).

**Each slice is one commit** on `build/18-my-care`.
- Never rebase. No merge of main (JR:122, :430).
- Each slice updates JR's progress.

**CSP**
- No `style` attribute in any rendered HTML. Widths and heights are set through CSSOM after hydration (`MyCare.tsx:105-109`; `docs/PLAN.md:40`).
- DR's and MC's inline styles become care.css classes (care.css:1-5).
- No HTML from strings in care code (`tests/unit/care-hygiene.test.ts:19-21`).

---

## 1. Scope

### 1.1 What phase D builds (P:1199: "Sharing (migration 0006), the health worker's view, the rule")

1. **Migration 0006.**
   - It holds plan 3.2's `shares` and `patient_codes` (P:498-522) and the sharing-code counts (DB7).
   - 0003's CHECK gains one action, `share_code_replaced` (DB12).
2. **The `SHARED` access rule** (P:683, :774-777), with a share step in the router (DB1).
3. **The patient's sharing routes** (P:728-731) and `shares` in `GET /care` (P:710).
4. **The health worker's routes** (P:738-748), and the live-share count on `GET /admin/workers` (P:757).
5. **The rule:** `needsCheckIn(history, now)` in `worker/rule.ts`, pure, using `worker/record.ts` (P:108, :549-588; CP:1038 B27).
6. **The limits on sharing codes** (P:768-769) and the audit rows (P:312, :741).
7. **The 8.3 access matrix** with its parity test (P:1097-1103; T4 at P:927).
8. **`/care/patients` and `/fil/care/patients`** (N10, P:1234), with the Patients island (P:115, :787). It is reached from My care and the account page (MC:73, AC:215).
9. **My care's sharing card** (MC:221-233), its code sheet, and its QR sheet (MC:278-284).
10. **QR drawing and scanning** (P:822-842), subject to DQ1.

### 1.2 Built as API only, or not built

- **API only, no control,** as B8 built the retract routes (CP:999):
  - `POST /worker/share-code` (P:738): the design has no control (W55);
  - `DELETE /worker/patients/{pid}` (P:742): none either (W56);
  - `POST /worker/patients/{pid}/medicines` and `…/medicines/{mid}/end` (P:747-748). H:280 lists "set or change a patient's medicines" as "Suggested next, not built", and P:44 leaves those out of version 1, against P:747-748 and decision 4's "both" (P:1216). See DB21 and W57.
- **Not built:**
  - a check-in time field (N9 at P:1233 is "your call with the doctor"). Version 1 sets `contacted_at = logged_at` (P:496). W58; C18 in 4.3.
  - "Last viewed" on the share list: "not in version 1" (P:1048).
  - search, sort and paging of the patient list (H:280; DR has none).
  - a "two in a row" reason (P:574; C9).

### 1.3 Left to later phases

- **Phase E** (P:1200):
  - export and deletion, which must now include `shares`, `patient_codes` and `share_tries` (T15's schema-listing test, P:1004);
  - retention of share, code, tries and audit rows (decision 5);
  - the notice and consent (W33, W34; JR:429).
- **Phase F** (P:1201):
  - the full suite, the access matrix against production (P:1187), and the drills;
  - **owner-run, on a real phone (8.6, P:1128, :1134):** scanning with Chrome on Android and Safari on an iPhone, and the list's speed on a low-end Android;
  - **after a deploy:** `post-deploy-check` reading `camera=(self)` (P:842; JR:228). It needs a Cloudflare resource, which is the owner's.
- **`scripts/care-reapply.mjs`,** the restore re-apply of `share_revoked` (RB:171, :174), is planned and not built. Phase D only makes sure each `share_revoked` row names its share (DB13).

---

## 2. Slices in build order

| # | Slice | Touches | Changes `dist/`? | Proof | Needs first |
|---|---|---|---|---|---|
| D0 | care-3: the sheet head at 320px (`90e5133`) | `src/styles/care.css`, `tests/e2e/care/care.spec.ts` | Must not | public proof, `test:care` | done |
| D1 | The rule | `worker/rule.ts`, `worker/labels.ts`, `tests/unit/care` | No | `tsc -p worker`, `npm test` | nothing |
| D2 | 0006, 0003's action, the sharing data layer | `migrations/`, `worker/db/`, `tests/unit/care` | No | as D1 | nothing |
| D3 | `SHARED`, the router's share step, `/me`'s `suspended`, the scope type test | `worker/access.ts`, `router.ts`, `routes/me.ts`, tests | No | as D1, plus the API suite | D2 |
| D4 | The patient's sharing routes, `shares` in `GET /care`, the code limits | `worker/routes/`, `worker/validate.ts`, tests | No | as D3 | D2 |
| D5 | The worker's list, record and redeem | `worker/routes/`, `worker/db/`, tests | No | as D3 | D1 to D4 |
| D6 | The worker's writes, ending a share, a new code, the admin count, the 8.3 matrix | `worker/`, `tests/` | No | as D3 | D5 |
| D7 | My patients' page and the ways in | `astro.config.mjs`, `src/care-pages`, `src/views`, `src/islands/care`, `src/content`, `scripts/{launch-check,care-assets,check-links,serve-dist}.mjs`, tests | **Must not** | the full public proof, gate, fresh-folder checks, care build, `test:care` | D3, D5 |
| D8 | My patients: the list and the record | `src/islands/care`, `src/lib/care`, `src/content`, `care.css`, tests | **Must not** | as D7: the public proof, fresh-folder checks, care build, and `test:care` with the first `patients.spec.ts` | D7 |
| D9 | My patients: the sheets, and Add a patient by typed code | same | **Must not** | as D8, with the sheets' browser tests | D6, D8 |
| D10 | My care: the sharing card and the code sheet | same | **Must not** | as D8, plus `test:care` (it edits My care) | D4; DQ2 for the code sheet |
| D11 | QR codes and the scanner | `package.json` and the lockfile (DQ1), or `src/lib/care/qr.ts`; islands; `care.css` | **Must not** | as D8, plus `test:care` and the lockfile's checks | DQ1; D9, D10 |
| D12 | Browser tests across the pages: privacy, Back, the scanner, the rule's absence | `tests/e2e/care/`, `playwright.config.ts` (care project only) | No | `test:care` | D7 to D11 |
| D13 | Records and the handover | `docs/`, `_handoff/` | No | none | all |

### Schedule and stop points (the lead, 18:22, in JR's newest notes)

- **The deadline is Wednesday 25 Nov, 15:00,** with the final commit and the one phase D report.
- **No new slice starts after Wednesday 12:00.** The slice in progress is finished. Then: a review of what's built, fixes, the final proofs one heavy job at a time, the name scrub (D13), and the report. Review findings not fixed by 15:00 go into JR as open.
- **Every slice is complete, tested and committed on its own,** so any stop point is clean. JR's progress is updated with every commit, not only at D13.
- **One batch tonight.** Send 4.1 and every group in 3.4 together, as the lead asked for "every blocking decision in one batch". The groups say which slice each answer opens.
- **Priority, if time runs short.** Build in the table's order, and cut from the end, never half a slice:
  - D11 first, which DQ1 gates anyway;
  - then D10's code sheet, which DQ2 gates;
  - then D9, the sheets;
  - D12 then covers whatever was built.
  - D1 to D8 and D13 are the floor: the Worker's whole API, tested, plus a My patients page that reads it, each with its own browser tests.
- **Heavy jobs, roughly:**
  - D1 to D6: `npm test` each, and the API suite from D3: about 10 guarded jobs;
  - D7 to D11: per slice, one or two public builds (the 9e48e7c `dist/` reused where section 0 allows), a care build, and the fresh-folder `npm test` and `npm run check`. That is about 20 to 25, plus `test:care` at D7 to D11;
  - D12, and the final proofs on Wednesday.
  - They share the lock with another project's jobs, so leave slack.

### D0. care-3: the sheet head (done: `90e5133`)

- **What:** the fix in care.css, scoped to My care's sheets. The title may wrap, and Cancel and Save keep their size (JR:427). The test is at `care.spec.ts:252`.
- **Proof** (JR's D0 note): `npm test` 3595, `npm run check` 0 errors, `test:care` 32. The public `dist/` is byte-identical, and the gate output is unchanged.

### D1. The rule (worker only, pure)

**Add `worker/rule.ts`**
- `needsCheckIn(history, now)` returns `{ status, open, reasons }` (P:551). Nothing stores a flag; `now` is passed in (P:553).
  - `open` is whether a condition holds with no check-in after it, worked out at every stage, as the prototype's `reason().open` is (CJ:160-174). The page shows the why line from it (DB16).
- **`history`, for one patient** (P:555):
  - `stages`, `times` and `marks`: `StageRow`, `DoseTime` and `Mark` from `record.ts:10-30`;
  - `feelings`: every entry of the last 7 days, superseded ones included, each with `feel_on`, `recorded_at`, `superseded_at` and its items. The flag window falls inside them;
  - `lastCheckIn`: the latest `contacted_at`, or null (P:580).
- **Today** is `manilaDate(now)` (P:562).
- **The missed condition** (P:570-573):
  - the missed days are the `missed` states of `record.ts`'s `days()` over `W`;
  - it holds with at least 2 of them;
  - its instant is the latest `manilaDayEnd(d)` among them (`time.ts:43`).
- **The flag condition** (P:575-579):
  - for each date in the flag window, walk that date's entries in `recorded_at` order;
  - an item on `FLAGGED` counts if the current (unsuperseded) entry has it;
  - its instant is the `recorded_at` of the first entry in the unbroken run that ends at the current entry;
  - the condition's instant is the latest such instant.
- **Needs a check-in (`open`)** when either condition holds and `lastCheckIn` isn't strictly after its instant (P:560, :581-583).
- **Status** (P:584-587):
  - `done` for `done`;
  - `new` for `screening` or `testing`;
  - otherwise `check` if `open`, else `ok`.
  - A patient with no stage gets the rule, as the prototype does (DB16).
- **Reasons** (P:588):
  - the missed dates in `W`;
  - each flagged item in the flag window, with its instant;
  - the complaints of the last 7 days: every item but `fine` in the current entries, in `FEELINGS` order (CJ:166-168);
  - `lastCheckIn`.

**Add to `worker/labels.ts`**, under its [REVIEW] header (`labels.ts:1-10`). These are named constants the doctor's answers can change (DB15):
- `RULE_DAYS = 7`: `W`, the 7 Manila dates ending today (P:572; C8);
- `RULE_MISSED = 2` (P:573; C4);
- `FLAG_DAYS = 3`: today and the two days before (P:575; C10);
- `COMPLAINT_DAYS = 7` (P:588; CJ:166).

**Tests: `tests/unit/care/rule.test.ts`**
- **Examples A to H** (P:594-633), each with `now` set and made-up rows. That includes B reversed, E's variant, and F under the provisional `W`.
- **A property test** (P:638):
  - random 30-day histories from a fixed-seed generator written in the test (no dependency);
  - checked against a slow version written from 4.3 alone, which walks every instant.
- **Today's changes never change a past day:** adding a medicine today, ending one, or setting `done` (P:639). The pattern is `record.test.ts:94`.
- **`open` at every stage:** a `testing` patient and a `done` patient with an open flag get `open: true` and status `new` or `done` (DB16).
- **The flag walk:**
  - a note-only re-save keeps the instant;
  - remove-then-add resets it (P:577-578; C11);
  - a superseded entry with the item, followed by a current entry without it, doesn't count.

**Proof:** `npx tsc -p worker/tsconfig.json`, then `npm test` (guarded).

### D2. Migration 0006, 0003's action and the sharing data layer (worker only)

**Add `migrations/0006_sharing.sql`**
- **Plan 3.2's SQL verbatim** (P:500-521): `shares`, `shares_live`, `shares_worker` and `patient_codes`.
- **Plus:**
  - `CREATE INDEX patient_codes_patient ON patient_codes (patient_id)`, for "a new one replaces the last" (P:731; DB8);
  - `share_tries`, for the counts that 5.4 says live in D1 (P:768-769; DB7).
- **The header:**
  - it may change until a database outside this Mac applies it, as 0004:10-11 says;
  - the two additions are listed against P:498-522.

**Change 0003's CHECK and `AUDIT_ACTIONS`** (`worker/db/audit.ts:8-16`)
- Add `'share_code_replaced'` (DB12).
- The header gets a dated line, as `name_changed` got (0003:2-3). 0003 may still change (0003:7-8).

**Add `worker/db/sharing.ts`.** Every function that reaches a patient takes a `PatientScope`, or returns the patient id only to `access.ts`.
- `workerByCode(db, code)`:
  - the profile name and facility of a worker whose `share_code` matches;
  - verified and not suspended only (P:729; T5 at P:933);
  - matched in plain text (DB10).
- `addShare(...)`:
  - an `INSERT … ON CONFLICT (patient_id, worker_id) WHERE revoked_at IS NULL DO NOTHING RETURNING id`, then the live row: so a repeat answers the existing share (DB5);
  - its `share_added` audit row goes in the same batch.
- `stopShare(...)`:
  - a conditional `UPDATE … RETURNING`, with `revoked_by`;
  - its `share_revoked` row, with target `shares:{id}` (DB13).
- `liveShares(db, scope)`.
- `issuePatientCode(...)`:
  - `newCode()` and `hmac(key, 'patient_code', code)` (`crypto.ts:29-37`, :75-83);
  - the patient's unused codes expire in the same batch (DB8);
  - `expires_at = now + 10 minutes` (P:731);
  - `patient_code_issued`.
- `redeemPatientCode(...)`, in one batch:
  - a conditional `UPDATE patient_codes SET used_at, used_by … WHERE code_hash = ? AND used_at IS NULL AND expires_at > ?`;
  - then an `INSERT INTO shares … SELECT … WHERE` that row was just used by this worker, `ON CONFLICT … DO NOTHING`;
  - then the audit rows.
- `countLookup`, `failRedeem`, `clearFailures` on `share_tries`:
  - count before checking, in one upsert with `RETURNING`, as data-A1 does (`worker/guard.ts:54-73`);
  - never let a UNIQUE error escape as a 500 (CP:1102; `router.ts:146-152`).

**Tests: `tests/unit/care/sharing-db.test.ts`,** on the real migrations
- `tests/unit/care/sqlite.ts:8` adds `0006_sharing.sql`.
- Each 0006 CHECK refuses a bad row (P:1093).
- `shares_live`: one live share per pair, and a new one after a stop.
- Deleting a patient's `user` row cascades their shares and codes; deleting a worker cascades their shares (P:1001).
- A second code expires the first. A code redeems once. An expired code finds nothing.
- `share_tries`: the 11th lookup in an hour is refused; the 5th failed redeem locks for an hour; the lock ends after it.
- `hygiene.test.ts:51-55` still matches the new CHECK.
- The "0001 to 0005" comments in `tests/api/run.sh:3` and `tests/unit/care/db.test.ts:1` become "0001 to 0006".

**Proof:** as D1.

### D3. `SHARED`, the router's share step, `/me`'s `suspended`, and the scope type test

**`worker/access.ts`**
- `RULES` gains `'SHARED'` (`:12`). `Verdict`'s refusal status becomes `401 | 403 | 404` (`:79`; RV:36-37, http-A13).
- `meets('SHARED')`:
  - no caller: 401 `no_session`;
  - not a worker, or no worker row: 403 `wrong_role`;
  - a worker: allowed, with the share still to check (DB1).
- `shareScope(db, caller, pid)` is the second and last maker of a `PatientScope` (`:28-39`).
  - It answers null, with no query, unless the worker is verified and not suspended. That status comes from `loadCaller`, which runs on every request (`:56-77`).
  - Otherwise one query: `SELECT 1 FROM shares WHERE patient_id = ?1 AND worker_id = ?2 AND revoked_at IS NULL`.

**`worker/router.ts`**
- After `admit` (`:143`), a route with `SHARED` runs `shareScope` with `params.pid`. Null answers 404 `not_found`; otherwise the handler gets the scope.
- `compile()` refuses a `SHARED` route without `{pid}` in its path (`:71-91`).
- The comments at `:4-5` and `:32` change: the share check is built.

**`worker/routes/me.ts`:** `meOf` adds `suspended` for workers, beside `verified` (`:17`; DB17).

**Tests**
- `router.test.ts`:
  - a `SHARED` case table on the SQLite world (DB35), through a test-only route table given to `makeApp`, since no real route uses `SHARED` yet. Cases: none (401); a patient and an admin (403); an unverified worker with a live share, a suspended one, one without a share, one with a stopped share, a made-up `pid` (all 404); the shared worker (the handler sees `scope.patientId === pid`);
  - `compile` refuses a `SHARED` route without `{pid}`.
- **The `PatientScope` type test** (P:1088; http-A10, RV:30-31): a file under `tests/unit/care/` with `// @ts-expect-error` lines, checked by `tsc -p worker`. It covers a plain object passed as a scope, and an object from a cast under another name. It adds to the text search at `hygiene.test.ts:42-44` and doesn't replace it.
- `/me` for a suspended worker: `suspended: true`. `tests/api/admin.test.ts:36` uses `toMatchObject`, so it holds.

**Proof:** as D1. Then the API suite, since `/me`'s answer changes and the suite hasn't run since 5cd563c.

### D4. The patient's sharing routes, `shares` in `GET /care`, and the code limits

**Routes** (all `PATIENT`; a new `worker/routes/sharing.ts`):

| Route | Plan | Built as |
|---|---|---|
| `care_share_preview POST /care/shares/preview` | P:728 | `worker_code` → 200 `{ display_name, facility_id }`; 404 for any code that finds no verified, active worker; 422 for one `readCode` can't read (DB6) |
| `care_share_add POST /care/shares` | P:729 | 201 `{ id, display_name, facility_id, since }`; 200 with the same body if already shared (DB5); 404 and 422 as the preview |
| `care_share_stop DELETE /care/shares/{shareId}` | P:730 | `{}` → 204; 404 for another patient's or a made-up id; 409 `already_stopped` (DB5) |
| `care_patient_code POST /care/patient-code` | P:731 | `{}` → 201 `{ code: "TBPH-XXXX-XXXX", expires_at }`; the last unused code expires (DB8) |

- **`worker/validate.ts`:**
  - `Fields.code(name)` wraps `readCode` (`crypto.ts:46-54`), so a malformed code is a field error, `invalid`;
  - `readCode` already refuses URLs, control characters and anything over 40 characters (T7).
- **The limits** (DB7): preview and share each count one lookup before anything else. Over 10 an hour gives 429 `too_many` with `Retry-After`, as `auth.ts:24-25` does.
- **`GET /care` gains `shares`** (P:710):
  - live shares, newest first, as `{ id, display_name, facility_id, since }` (DB9);
  - one more statement in `careRows`' batch (`db/care.ts:112-140`).
- **Audit:** `share_added`, `share_revoked` and `patient_code_issued`, each in its change's batch (DB13).
- **Index:** the four routes in `routes/index.ts`, and the table at `router.test.ts:48-86`.

**Tests**
- **Unit, on the SQLite world** (`tests/unit/care/sharing-routes.test.ts`):
  - a preview shows the worker's name and facility;
  - unknown, unverified and suspended workers' codes give 404; a malformed code gives 422; the 11th lookup gives 429;
  - a share, then a repeat (200); it shows in `GET /care`;
  - a stop, then a repeat stop (409); B's share id under A (404);
  - two patient codes: the first no longer redeems;
  - every audit row names a table and id, and no row holds a code;
  - `care-routes.test.ts:234-245` (`ROUTES_TRIED`) gains the four routes for the refused callers.
- **API, on workerd** (`tests/api/sharing.test.ts`):
  - a worker on `phone(0)`, through a new `workerCookie` helper; and patient A through `patientCookie(admin, phone(1))`, which works whichever file ran first (`helpers.ts:157-161`). The file's state rules are DB34's;
  - it checks that the partial-index upsert works on D1, the 429's `Retry-After`, and the six headers;
  - every value carries "Sample record fixture", so run.sh's T10 scan covers it (`run.sh:114`, which already covers `TBPH-XXXX-XXXX`).

**Proof:** `tsc -p worker`, `npm test`, then the API suite (guarded).

### D5. The health worker's list, record and redeem

**Routes** (a new `worker/routes/patients.ts`; `GET /worker` stays in `routes/worker.ts`):

| Route | Rule | Built as |
|---|---|---|
| `worker_patients GET /worker/patients` | WORKER | `{ today, counts: { all, check, feel, ok }, patients: [...] }`. Each patient: `{ id, display_name, stage, month (when intensive or continuation), days (7 states), complete, counted, status, open, reasons }` (P:739; DB16, DB18, DB19) |
| `worker_patient_add POST /worker/patients` | WORKER | `patient_code` → 201 `{ patient_id }`; 200 if already shared (DB5); 404 for a wrong, expired or used code; 422 if malformed; 429 over the limits (DB6, DB7) |
| `worker_patient GET /worker/patients/{pid}` | SHARED | the record as DR:94-139 shows it (DB20); one `record_viewed` row in the same batch (P:741) |

**Add `worker/db/worker-view.ts`**
- **The list:** one `db.batch()` of about six statements across the worker's live shares (P:781):
  - shares joined with `profiles` and `patients`;
  - stage history;
  - medicine times active in the 7 days;
  - live marks;
  - feelings with items, superseded ones included, from the 7 days (the flag window falls inside them);
  - the last check-in per patient.
  - Plus one `record_viewed` row (DB13).
- **The record:** one batch for the patient's history over 14 days, the groups, and the audit row.
  - Feelings: the newest 5 current entries.
  - Missed days over 14 days, each with its reason or none.
  - Check-ins, questions, results and consultations: the newest 50 each, as B20 (CP:1026); retracted entries left out.
  - Current medicines with their times.
  - Weights: the newest 5, and the first.
  - The household.
- `record.ts`'s `days()` gives the 7 and the 14 states (`:76-84`). `rule.ts` gives `status` and `reasons`.
- **Order:** `check`, `ok`, `new`, `done`, then name by code point (CJ:175-179; DB19).

**Tests**
- **Unit:**
  - the list holds only this worker's live shares;
  - statuses for a patient as in examples A and C;
  - counts and order;
  - the record's groups and limits;
  - `record_viewed` rows: one per record view with `patient_id`; one per list load without one;
  - redeem: 201, the share, and `patient_code_redeemed` with `share_added`; expired and used codes give 404; 5 failures lock, after which even a right code gets 429; already shared gives 200;
  - an unverified worker gets 403 `not_verified` (WORKER, `access.ts:96`).
- **8.2's budgets** (P:1095): with 200 synthetic patients shared with one worker, the list makes exactly one `db.batch()` call, and `EXPLAIN QUERY PLAN` shows each statement on an index. Real rows-read figures need the alpha's metrics (8.5), so that line stays partly open.
- **API:** the list, the record, and a redeem with a code from D4's route, on workerd.

**Proof:** as D4.

### D6. The worker's writes, ending a share, a new code, the admin count, and the access matrix

**Routes** (`worker/routes/patients.ts`; all `SHARED` except the last):

| Route | Plan | Built as |
|---|---|---|
| `worker_note POST /worker/patients/{pid}/notes` | P:743 | `notes` (1 to 2000, 0004:81), `next_visit_on` (today or later, optional) → 201. A consultation dated today (DB11) |
| `worker_stage POST …/stage` | P:744 | `stage` → 201, effective today (`setStage` with role `worker`, `db/care.ts:290-297`) |
| `worker_checkin POST …/check-ins` | P:745 | `how` (`CHECK_IN_HOWS`), `agreed` (1 to 1000) → 201 `{ id, status, open, reasons }` (DB14) |
| `worker_answer POST …/questions/{qid}/answer` | P:746 | `answer` (1 to 1000) → 200; 409 `already_answered`; 404 for another patient's or a retracted question (DB14) |
| `worker_medicine_add POST …/medicines` | P:747 | as the patient's route; API only (DB21) |
| `worker_medicine_end POST …/medicines/{mid}/end` | P:748 | `ends_on` (today or later); a worker ends any medicine (`db/care.ts:276`); API only |
| `worker_patient_stop DELETE /worker/patients/{pid}` | P:742 | `{}` → 204, `revoked_by` the worker; API only (DB21) |
| `worker_share_code POST /worker/share-code` (WORKER) | P:738 | `{}` → 200 `{ share_code }`; the old code stops matching; `share_code_replaced`; API only (DB12) |

- **`worker/db/care.ts`:**
  - its writes (`addMedicine`, `endMedicine`, `setStage`, `addConsultation`) take an optional list of extra statements for the same batch: the audit row (DB13). Patient routes pass none (B9, JR:128);
  - new `addCheckIn` and `answerQuestion`, each with `touch` (DB11).
- **Audit:** `note_added`, `stage_set`, `checkin_added`, `answer_added`, `medicine_added`, `medicine_ended` and `share_revoked`, each with `patient_id` and a `table:id` target (P:312; `audit.ts:20-34`).
- **`GET /admin/workers`** adds `live_shares`, a count (P:757; `db/people.ts:182-190`; `routes/admin.ts:53-66`). `tests/api/admin.test.ts:80` compares the row exactly, so it changes.

**The access matrix: `tests/unit/care/access-matrix.test.ts`** (P:1097-1103; T4, T5, T14)
- **Callers,** in the SQLite world: anonymous, patient A, patient B, patient C without consent (as `care-routes.test.ts:35`), a worker shared with A, a worker not shared, a worker whose share was stopped, an unverified worker, a suspended worker, and an admin. That is nine accounts, which the ten numbers `+63900000000[0-9]` cover. `"user".phoneNumber` is UNIQUE (0001:5).
- **Routes:** every route in `ROUTES`, with A's ids, B's ids and made-up ids.
- **One table of expected statuses** in the file, from DB1 and DB2:
  - PATIENT routes refuse workers and admins (403 `wrong_role`) and C (403 `no_consent`);
  - WORKER routes refuse the unverified (403 `not_verified`), the suspended (403 `suspended`) and non-workers (403 `wrong_role`);
  - SHARED routes give 404 to every worker but the shared one, with any `pid`, and 403 `wrong_role` to patients and admins;
  - ADMIN routes refuse everyone else;
  - anonymous gets 401 except on PUBLIC routes.
- **Parity:** the test fails if `ROUTES` has a route the table doesn't, or the reverse.
- **Mismatched child ids:** B's question, medicine and share ids with A's `pid` give 404 (P:1103; P:776).
- **A few T8 cases on the new writes:** a foreign `Origin`, and none (P:950; `router.ts:129`).
- **Speed:** build a fresh world per caller and route, or roll back between requests. Keep `npm test`'s time in check, and note the time in the proof.

**Other tests**
- **T9** (P:958): `<img src=x onerror=…>` and `</script>` in a note, what was agreed, an answer and a medicine name are stored and returned as they were.
- **T1 and T5 on workerd:**
  - `phone(0)`'s worker resets their PIN: the record gives 404 until an admin verifies them again (P:902);
  - after a rename it gives 404 too.
- **API:** each write once, with the six headers.

**Proof:** as D4.

### D7. My patients' page and the ways in (the first slice that could change `dist/`)

**Pages**
- `CARE_ROUTES` (`astro.config.mjs:49-57`) gains:
  - `['/care/patients', './src/care-pages/care/patients.astro']`;
  - `['/fil/care/patients', './src/care-pages/fil/care/patients.astro']`.
- The two `src/care-pages/` files are one-line wrappers, as `care.astro` is.
- **`src/views/Patients.astro`**, modelled on `src/views/MyCare.astro:1-44`:
  - BaseLayout with `current="care" noindex`;
  - the banner unless `TBPH_PRODUCTION` is `true` (B15);
  - it imports `care.css`;
  - it passes one language's strings (B14).
- **`src/islands/care/Patients.tsx`, the states only:**
  - **loading:** the skeleton as classes (DR:42-49);
  - **failed:** errText and Try again (DR:50-56);
  - **the gate** for anyone signed out, a patient or an admin: h1, gate, and Log in to `/care/account#login` (DR:57-63; DB24);
  - **an unverified or suspended worker:** h1, W36's line, the emergency line (W37) and Log out;
  - **a verified worker:** h1, then Log out. The list arrives in D8;
  - the emergency line and Log out on every signed-in state (P:789).
  - It loads `GET /worker/patients` and reads 401 and 403 as the design's states (DB22).

**Copy:** `src/content/patients.ts`, export `myPatients`
- `patientsTitle`: DR:25 for EN; the FIL is `derived` from the FIL h1, as `careMeta.careTitle` is (`mycare.ts:10`).
- `patientsDescription`: DR:26 for EN; the FIL is an `owner` slot, W35.
- h1, gate, loading and errText from DR:210-212 (3.2).
- `myPatients` joins `CARE_DICTS` (`scripts/launch-check.mjs:64`) **in this commit**, or the public gate's counts change.

**The ways in** (DB17, DB23)
- `src/lib/care-paths.ts` gains `CARE_PATIENTS_PAGE = '/care/patients'`, beside `CARE_PAGE` (`:9`). Never in i18n's `ROUTES`.
- **My care** (`MyCare.tsx:176-188`):
  - `notRecord` reads `/me`'s `suspended`;
  - a verified, active worker gets docLede and goDoctor ("Open My patients", MC:73/303);
  - a suspended worker gets W4 (`myCare.wrongRole`), as JR:357 meant.
- **The account panel** (`Account.tsx:345-355`):
  - goDoctor (AC:155/169) for a verified, active worker;
  - such a worker's log-in goes to My patients, as AC:187 does, unless T24's notice has tries to show (`Account.tsx:184-200`).
- **Copy:** `myCare.goDoctor` (MC:303/322) and `account.goDoctor` (AC:155/169).
- **Shared helpers:** `useStyle`, `Bar` and `Spark` move from `MyCare.tsx:105-136` to `src/islands/care/parts.tsx` (DB28). They move here because this slice runs `test:care`, which covers My care's use of them.

**Scripts**
- **`scripts/care-assets.mjs:17`:** `CARE_PAGES` gains `care/patients.html` and `fil/care/patients.html`. The Patients island and its chunks then stay out of the precache (B23); `care-assets.test.ts:48-53` checks the config has them.
- **`scripts/check-links.mjs:138`:** a public build must build neither page.
- **`scripts/serve-dist.mjs:64-82`** reads `! Name` lines as "drop that header" (DB27), with a unit test. Public `_headers` has none (`tests/unit/care/headers.test.ts:7-12`).

**Tests**
- `tests/unit/care-pages.test.ts`:
  - `ALL` (`:39-46`);
  - the view importers (`:78-80`): `Patients.astro` only from the two new pages;
  - the `care.css` importers (`:81`): the three views;
  - the `careOnly` regex (`:84`) gains `Patients`.
- `tests/unit/launch-check.test.ts:116-124`: a `myPatients` string counts only in a care build, as the other care dictionaries' do.
- `tests/e2e/care/api.ts`:
  - `/me` gains `suspended`;
  - the worker routes answer (`:114` gives 403 to everyone who isn't a patient today);
  - the worker tests at `care.spec.ts:109-135` and `:491` (working-tree lines) change with goDoctor and the redirect.

**Proof**
1. The public `dist/` is byte-identical to 9e48e7c's, built in the same folder.
2. The gate's output is the same.
3. On a fresh folder: `npm test` and `npm run check`.
4. A care build passes `check-budgets`, `check-links`, `check-dashes` and `build-sw`. Record the precache count; the patients pages add none.
5. `test:care`.

### D8. My patients: the list and the record (read only)

**The list** (DR:66-93)
- The title row with Add a patient. Its sheet comes in D9.
- The four chips with counts from the API (DR:73-75, :305; DB19).
- The rows (DR:76-87):
  - name and status (`.c-status` with `data-s`);
  - the meta line: the stage and month ("{stage}, month {m} of {t}", DR:307), 7 dots (`aria-hidden`), and weekSum or noDoses (DR:313);
  - the why line whenever the API says `open`, whatever the status, as DR:83 and :304 show it (DB16).
- none, key and Log out (DR:88-91). The demo line isn't shown (DB25).

**The record** (DR:94-139)
- The header: name (an h2 with `tabindex="-1"`), status, "Last updated {d}" from `updated_at` in Manila (B16), the why line, lastFollow, and Log a check-in. Its sheet comes in D9.
- The Stage card: the strip, `stepOf`, the label, and the bar with dayOf, the width set through CSSOM. With no stage, D3's rule applies (CP:967-974).
- The Last 14 days card: dots with `role="img"`, adh14 or adhNone, and today's line.
- The groups in DR:349's order: How they feel, Missed doses, Check-ins, Questions, Medicines, Results, Consultations, Weight, People they live with.
- Add a note. Its sheet comes in D9.

**Layout and focus** (DR:204, :254-256; theme:882-891)
- One pane under 64em (1024px), and two from 64em, with the first patient open.
- Cards side by side from 45em (720px).
- On a phone, picking a patient scrolls to the top and focuses the name. Back returns to the list and focuses its h1 (DB26).

**Code**
- **`care.css`** ports `.c-chips`, `.c-chip`, `.c-count`, `.c-plist`, `.c-prow`, `.c-pname`, `.c-pmeta`, `.c-status`, `.c-dots`, `.c-dot`, `.c-pwhy`, `.c-split`, `.c-pane`, `.c-detail`, `.c-only-narrow`, `.c-only-wide` and `.c-grid2` (theme.css:786-897). It adds a wide column class for DR:41's 1180px, and replaces DR's inline styles.
  - Check every port against the whole table at CP:430-440: `phone-feel.test.ts` (`dvh`, `touch-action`, the count of touch handlers, transitions), `depth.test.ts` (card shadows, glass) and `breakpoints.test.ts:59`. Name the care file in a test only where it must be, as C6 did.
  - For example, `.c-pane`'s `100dvh` (theme:886) meets `phone-feel.test.ts:89-105`, which allows `dvh` on `body`, `.page` and `.sheet` only. Name the care file there, or use a sticky pane without `dvh`.
- **Shared helpers:** `parts.tsx` (moved in D7, DB28).
- **Formatting:** `src/lib/care/format.ts` serves dates, times and `stripSteps`.
- **Copy:** `myPatients` gains the list and record strings; a new export `careHow` (CJ:17/21) joins `CARE_DICTS` in this commit.

**Tests** (root `tests/unit/`)
- The row's text from an API answer: the stage and month, and weekSum or noDoses.
- The why line follows `open`, `new` and `done` included. As DR:304 does, while `open` it joins whyMissed (2 or more missed days in `W`) and whyFeel (the flagged items in the flag window) with ". " (DB16).
- The chip filter: `feel` counts complaints whatever the status.
- The record's groups, empty and full.
- `care-hygiene.test.ts` covers the new island: no `innerHTML`, no `URLSearchParams`, no storage.

**Browser tests:** a first `tests/e2e/care/patients.spec.ts`, since D12 might not be reached by Wednesday 12:00. Each slice stands tested on its own (JR, the lead at 18:22):
- the stub (`tests/e2e/care/api.ts`) answers the list and the record, for verified, unverified and suspended workers;
- the states: loading, failed, the gate, W36's state;
- the list with its filters and counts; picking a patient; the record's cards and groups;
- one pane at 390×640 and 320×568, two at 1280 wide; focus on pick and on back;
- axe; English and Filipino; the banner and the emergency line;
- no CSP violation, which the fixtures catch (`tests/e2e/fixtures.ts:5-31`). DR is full of inline styles, so this matters here.

**Proof:** as D7: the public proof, fresh-folder checks, care build, and `test:care`.

### D9. My patients: the sheets, and Add a patient by typed code

**Sheets on `FormSheet`** (DR:147-197; `FormSheet.tsx`)
- **Add a note:** fNotes and fNext, with eNote for a blank note.
- **Update stage:** a radio list of the five stages, with `PickList`'s keys.
- **Log a check-in:** fHow as the design's `<select>` (DR:163), with careHow's labels; fFollowNote; eFollow.
- **Answer the question:** the question in bold, fAns, eAns.
- **Add a patient:**
  - a segmented pair: tabMine and tabScan;
  - **Show my code:** the code as text (`.c-codebig`) from `GET /worker`, and codeNote. Close, no Save. The QR comes in D11;
  - **Scan their code:** orType and Add, with eScan for a blank field. No camera box until D11 (H:225).

**After a save**
- Refetch the record, and the list for a status change. A check-in answers with the new status (DB14).
- A 404 refetches the list (DB22).
- A redeem opens the new patient's record (DB5).

**Errors**
- W41: a failed save (`myCare.eSave`, proposed).
- W42: too long (`myCare.eTooLong`, proposed), with `{max}` from `src/lib/care/limits.ts`. Its worker entries (`notes` 2000, `agreed` 1000, `answer` 1000) are tied to the new handlers by `care-client.test.ts:57-72`, which then also reads `worker/routes/patients.ts`.
- W43 to W45 for the rest.

**Browser tests:** `patients.spec.ts` gains the sheets:
- note, stage, check-in and answer, each saved and refused, with what was typed kept;
- Add a patient by typed code;
- at 390×640 and 320×568, every row reachable and Save in view (P:1110);
- axe on each sheet; T9's payloads render literally.

**Proof:** as D8.

### D10. My care: the sharing card and the code sheet

**The card** (MC:221-233): after People I live with, before the emergency line.
- shareH and shareNote.
- The share list: the name, since ("Sharing since {d}"), and Stop sharing, as `.c-link`. The rows are classes, not MC:226/229's inline styles.
- shareCode, once the code sheet can be built (below). showQr comes in D11.

**Stop sharing**
- At once, with no confirmation, as MC:226 and P:730 have it.
- 404 or 409 refetches `GET /care` (DB5). A network or server failure shows W50.

**The code sheet** (DQ2)
- **Step 1, as designed:** shareCode as the title, codeLabel, Save, and eCode for a blank field (MC:316, :386, :433). A wrong or unknown code gives W48; too many tries, W49.
- **Step 2:** the worker's name and facility (data), with W46's words and confirm control, and W47 if T23's notice sits here.
  - The facility's name comes from the site's own `/data/facilities.json` (`FACILITIES_URL`, `src/lib/core/data.ts:7`; rows carry `id` and `name`, `facility.ts:13-16`). It is precached in every build (`build-sw.mjs:55`); DB9.
  - The island fetches that file with a care-side copy of the path, tied to `FACILITIES_URL` by a test, and imports nothing from `src/lib/core/`. An import could make a chunk shared with public pages, which `careOnlyAssets` would then precache. Recount the precache in this slice's care build.
- **Confirm** posts `/care/shares`, closes the sheet and refetches.
- **Until DQ2 is answered and W46 arrives,** the code sheet and its shareCode button are held: step 1 alone can't share without step 2. The card, the list and Stop sharing ship. They show shares a worker made by redeeming a code (D5), and shares made through the API in tests.

**Copy:** shareH, shareNote, since, stop, shareCode, codeLabel and eCode join `myCare` (MC:315-316/334-335).

**Tests:** `tests/e2e/care/api.ts`'s `sampleRecord()` gains `shares` now, and `care.spec.ts`'s existing tests must still pass with the card on the page.

**Proof:** as D8, plus `test:care`.

### D11. QR codes and the scanner (needs DQ1)

**Drawing**
- The library (or the port, if DQ1 takes the alternative) draws an SVG path for the bare code (P:834), rendered by Preact as attributes, never `innerHTML`.
- `.c-qr`, `.c-codebig` and `.c-finder` are ported (theme:867-870), checked against CP:430-440's table as in D8. The QR colours are care-only tokens, dark on white in both themes (theme:36-37 has no dark override).
- **My care's QR sheet** (MC:278-284):
  - showQr opens it, and it posts `/care/patient-code` (DB8);
  - qrTitle, the QR with qrAria, the code and qrNote, with Close;
  - while the sheet is open, the island gets a new code just before the old one expires, so the sheet never shows a dead code and needs no "new code" control (DB8);
  - W51's line (once, 10 minutes) joins when the lead gives it. Meanwhile there's an `owner` slot.
- **My patients' Show my code** gains the QR, with DR's qrAria.
- **Budget:** the encoder loads when a QR sheet opens (a dynamic import), so first-load JavaScript doesn't grow. Recount `check-budgets`. Whether it counts lazy chunks is unverified.

**Scanning, on Scan their code only** (P:836-841; T7)
- Tapping the tab is the tap that starts the camera (P:839).
- `BarcodeDetector` where it exists; otherwise `qr/decode.js`, loaded then (DQ1).
- The rear camera through `getUserMedia`; frames stay on the phone. The camera stops when the tab or the sheet closes.
- The finder (DR:187) shows its text until the video starts.
- **Only our format:** a client copy of the code pattern in `src/lib/care/code.ts`, tied to `worker/crypto.ts:24-26` by a test that reads that file, as `care-client.test.ts` does for limits. Anything else shows W53 and keeps the camera open.
- **The typed field** stays (P:841). Camera problems show W54 (DB29).

**If DQ1 is yes**
- **The vetting**, as phase B did for Better Auth (JR:199-200):
  - `qr@0.7.2` in the root `dependencies`, exact;
  - resolved with `--before=2026-11-09` (T22: at least two weeks old, P:1043) and `--ignore-scripts`;
  - the lockfile diff adds that one package, from registry.npmjs.org, with an integrity hash and no install script;
  - `npm ci --ignore-scripts` and `npm audit`, each through the guard.
- **The first lockfile change on this branch** (JR:12). Rebuild the 9e48e7c baseline in `same` after the install (section 0).

**Tests:** the code filter (URLs, long text, control characters, lower case and spaces); the QR path for a fixed code against a fixed matrix (port), or the library's output size (library).

**Proof:** as D8, plus `test:care` and the vetting.

### D12. Browser tests on a care build

**The stub** (`tests/e2e/care/api.ts`, begun in D7 to D10): the writes, `/worker`, the redeem.
- Preview, share, stop and the patient code (`shares` joined `sampleRecord()` in D10).

**`patients.spec.ts` additions,** across the page (D8 and D9 brought its first tests):
- keyboard only, end to end (P:1111);
- the banner and the emergency line in every signed-in state (P:789);
- Log out, then Back, shows no record (T12).
- Storage holds only `tbph-lang`; Cache Storage has no `/api` or `/care` (T11).
- T9's payloads render literally; no CSP violation (`tests/e2e/fixtures.ts:5-31`).

**`care.spec.ts` additions**
- Sharing preview and stop (P:1108); the QR sheet; goDoctor and the worker's redirect.

**The scanner**
- The `care` project gets Chromium's fake camera flags (`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`) and the camera permission.
- The test proves the permission is asked only after Scan (T7), and that the typed path works.
- Real scanning is owner-run on phones (8.6).

**`no-rule.spec.ts`** (P:640, narrowed by B17): a care build's `dist/_astro` has no `needsCheckIn`, no `FLAGGED`, and no `'yellow','vision'` array literal.

**Proof:** `GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh npm run test:care`.

### D13. Records and the handover

**`docs/MY-CARE-PLAN.md`**
- 3.2: 0006 as built, with `share_tries` and the index; 0003's new action.
- 4: the rule's constants and inputs (DB15, DB16).
- 5.2 and 5.5: `SHARED`'s 404 and the share step (DB1).
- 5.3: the routes as built, `/me`'s `suspended`, and the API-only routes (DB21).
- 5.4: where the sharing counts live.
- 6.3: the QR as built (DQ1).
- 8.3: the matrix as built.
- 13: new open points: worker codes in plain text against T6's test (DB10); P:44 against P:747-748 (DB21); the list's audit row (DB13).

**`docs/RUNBOOK.md`**
- 6: the restore re-applies `share_revoked` by its `shares:{id}` target (RB:171); `care-reapply.mjs` is still planned (RB:174).
- 4: reviewing `/care/patients` locally.

**The name scrub** (JR's newest notes; before the final commit)
- The branch may be pushed to the public repo as a backup, on the owner's yes.
- `git grep` the committed files for account, usage and other-project names, and write "the owner" or "another project" instead. Paths that CLAUDE.md already gives can stay.
- JR's scratch-worktree paths (JR:333, :412) carry an account name.
- Show the `git grep` in the report.

**`_handoff/JR-MY-CARE.md`:** progress, then two sections for whoever picks it up:
- **State at the end of phase D:**
  - each slice's commit and proof;
  - the W items still open, with their slice;
  - DQ1 and DQ2's answers;
  - the doctor's items (4.3);
  - the owner's items (V36).
- **Picking My care up again:**
  - Node 22.23.4 first on PATH (JR:331);
  - `( cd worker && npm ci --ignore-scripts )`;
  - the commands in section 0;
  - the scratch worktree (remove it with `git worktree remove` when no proof needs it, JR:449);
  - the merge from main, never a rebase, keeping R5, V36 and V37 with MC1 onward above them (JR:124, :448).

**Proof:** none.

---

## 3. Copy inventory

### 3.1 Markers, and where each string goes

**FIL-REVIEW**
- On every Filipino string from DR, MC and CJ. H:211 and H:268 say "All Filipino here is FIL-REVIEW", for H:216-217 and H:275. The rest follow CP:597's convention (`docs/PLAN.md:291`, D10).
- `ui()` adds the flag itself (`src/content/types.ts:50-52`).

**[REVIEW]**
- B13 (CP:1015): `REVIEW` on every care EN string, with a note naming the C-item where one applies.
- The named items in phase D's strings: C1 (complaints and the flagged two), C3 (missed-dose reasons), C4 (the rule), C6 (stages), C7 (every line, the emergency line named), C8 (the 7 days), C12 (statuses for screening and testing), C13 (a missed day), C16 (month and day of treatment), C17 (result kinds), C18 (check-ins) and C19 (`done`). They are cited per row below.

**[VERIFY]:** none in DR, MC's sharing parts, CJ or QR (copy map 0; grep).

**No em dash** in DR (copy map 0) or MC:301-348 (CP:623). `check-dashes` and `parity.test.ts:62-65` enforce it.

**Helpers**
- `ui(en, fil, 'Doctor.dc.html' | 'MyCare.dc.html' | 'Account.dc.html' | 'tbph-care.js', ['REVIEW'])`.
- Templates are checked piece by piece (`parity.test.ts:91-97`).
- A string with no source is `origin: 'owner'` with empty text, and it blocks the alpha (`types.ts:17-18`, :34).

**Dictionaries**
- **New exports:** `myPatients` (`src/content/patients.ts`), and `careHow` in the same file. Both join `CARE_DICTS` in the commit of their first string (`launch-check.mjs:64`).
- **Existing exports that gain keys:** `myCare` (sharing, close, goDoctor) and `account` (goDoctor). Both are already in `CARE_DICTS`.
- **Taken export names:** `care`, `careMeta`, `myCare`, `account`, `careChrome` and the rest (code map 4.8). `careChrome` stays two keys (`i18n.test.ts:122`).

**Reuse:** only where the design reuses a string identically in both languages. The view passes the existing key, and no copy is made. Near-twins get their own keys: `qAsked` and `qWait` without their full stops, "Mga gamot" against "Gamot", `stageH` "Stage" against "My stage".

### 3.2 Strings phase D shows

**My patients: page and states** (`myPatients` unless "reuse" is given)

| Key | EN | FIL | Source | Markers | Slice |
|---|---|---|---|---|---|
| patientsTitle | My patients \| TB PH | Aking mga pasyente \| TB PH: `derived` from the FIL h1, as `careMeta.careTitle` (`mycare.ts:10`) | DR:25; DR:226 | R | D7 |
| patientsDescription | For health workers: the patients who shared their TB care record with you. | `owner`: **W35** | DR:26 | R | D7 |
| banner | reuse `myCare.banner` (identical, DR:210/226 = MC:301/320) | | | R | D7 |
| h1 | My patients | Aking mga pasyente | DR:210/226 | R | D7 |
| gate | This page is for health workers. Log in with a health worker account to see the patients who shared their record with you. | Para sa mga health worker ang pahinang ito. Mag-log in gamit ang health worker account para makita ang mga pasyenteng nagbahagi ng kanilang record sa iyo. | DR:211/227 | R | D7 |
| login | reuse `myCare.login` (DR:211/227 = MC) | | | R | D7 |
| loading | Loading your patients | Kinukuha ang iyong mga pasyente | DR:212/228 | R | D7 |
| errText | The list didn't load. Check your connection and try again. | Hindi nakuha ang listahan. Tingnan ang inyong koneksiyon at subukang muli. | DR:212/228 | R | D7 |
| retry | reuse `myCare.retry` (DR:212/228 = MC) | | | R | D7 |
| logout | reuse `myCare.logout` (DR:225/241 = MC) | | | R | D7 |
| safety | reuse `myCare.safety` (MC:318/337), **W37** | | P:789 | R (C7, named) | D7 |

**The list** (DR:66-93)

| Key | EN | FIL | Source | Markers | Slice |
|---|---|---|---|---|---|
| addPatient | Add a patient | Magdagdag ng pasyente | DR:221/237 | R | D8 |
| filterAria | Show | Ipakita | DR:213/229 | R | D8 |
| fAll | All | Lahat | DR:213/229 | R | D8 |
| stCheck | Needs a check-in | Kailangang kumustahin | DR:215/231 | R (C4) | D8 |
| fFeel | Reported a problem | May iniulat na problema | DR:225/241 | R (C1) | D8 |
| stOk | On track | Tuloy-tuloy | DR:215/231 | R (C4) | D8 |
| stNew | Not on treatment yet | Hindi pa nagsisimula ng gamutan | DR:215/231 | R (C6, C12) | D8 |
| stDone | Completed | Tapos na | DR:215/231 | R (C6, C19) | D8 |
| monthOf | month {m} of {t} | buwan {m} sa {t} | DR:214/230 | R (C16) | D8 |
| weekSum | {n} of {m} days | {n} sa {m} araw | DR:214/230 | R (C13) | D8 |
| noDoses | No doses due | Walang dapat inumin | DR:214/230 | R | D8 |
| whyMissed | Missed {n} of the last 7 days | May hindi nainom sa {n} sa nakaraang 7 araw | DR:225/241 | R (C4, C8) | D8 |
| whyFeel | Reported: {x} | Iniulat: {x} | DR:225/241 | R (C1, C4) | D8 |
| key | A filled dot is a day with every dose taken. A ring is a day with a missed dose. | Ang punong bilog ay araw na nainom lahat. Ang bilog na walang laman ay araw na may hindi nainom. | DR:216/232 | R (C13) | D8 |
| none | No patients here. | Walang pasyente rito. | DR:213/229 | R | D8 |
| choose | Choose a patient to see their record. | Pumili ng pasyente para makita ang kanilang record. | DR:213/229 | R | D8 |
| stage names | reuse `careStage.*` (DR:244/245 = MC:341/342) | | | R (C6) | D8 |

The joiner between whyMissed and whyFeel is ". ", and the stage and month join with ", " (DR:304, :307). These are formats, not copy.

**The record** (DR:94-139)

| Key | EN | FIL | Source | Markers | Slice |
|---|---|---|---|---|---|
| updated | Last updated {d} | Huling na-update noong {d} | DR:217/233 | R | D8 |
| lastFollow | Last check-in: {d}, {how}. {note} | Huling pangungumusta: {d}, {how}. {note} | DR:225/241 | R (C4, C18) | D8 |
| followBtn | Log a check-in | Itala ang pangungumusta | DR:225/241 | R (C18) | D8 |
| stageH | Stage | Yugto | DR:217/233 | R | D8 |
| stepOf, dayOf | reuse `myCare.stepOf`, `myCare.dayOf` (identical) | | DR:217/233 | R (C16 on dayOf) | D8 |
| changeStage | Update stage | I-update ang yugto | DR:217/233 | R (C6, C19) | D8 |
| adhH | Last 14 days | Nakaraang 14 na araw | DR:218/234 | R | D8 |
| adh14 | reuse `myCare.monthSum` (identical, DR:218/234 = MC:308/327) | | | R (C13) | D8 |
| adhNone | No doses were due in the last 14 days. | Walang dapat inumin sa nakaraang 14 na araw. | DR:218/234 | R | D8 |
| todayDone | Today's doses are marked as taken. | Namarkahan nang nainom ang mga gamot ngayong araw. | DR:218/234 | R | D8 |
| todayOpen | Today's doses are not marked yet. | Hindi pa namamarkahan ang mga gamot ngayong araw. | DR:218/234 | R | D8 |
| todayNone | No doses are due today. | Walang dapat inumin ngayong araw. | DR:218/234 | R | D8 |
| gFeel | How they feel | Ang pakiramdam nila | DR:225/241 | R (C1) | D8 |
| complaints | reuse `careFeel.*` (CJ:15/19) | | | R (C1) | D8 |
| gMissed | Missed doses | Mga hindi nainom | DR:225/241 | R (C3) | D8 |
| reasons | reuse `careWhy.*` (CJ:16/20) | | | R (C3) | D8 |
| noWhy | No reason given yet | Wala pang ibinigay na dahilan | DR:225/241 | R (C3) | D8 |
| gFollow | Check-ins | Mga pangungumusta | DR:225/241 | R | D8 |
| careHow.call, .text, .visit | Phone call; Text message; Home or clinic visit | Tawag sa telepono; Text message; Pagbisita sa bahay o klinika | CJ:17/21 | R | D8 |
| gQ | Questions | Mga tanong | DR:225/241 | R | D8 |
| qAsked | Asked {d} | Itinanong noong {d} | DR:225/241 | R | D8 |
| qWait | Not answered yet | Hindi pa nasasagot | DR:225/241 | R | D8 |
| qAnsBy | Answered {d} | Sinagot noong {d} | DR:225/241 | R | D8 |
| ansBtn | Answer | Sagutin | DR:225/241 | R | D8 |
| gMeds | Medicines | Mga gamot | DR:219/235 | R | D8 |
| gResults | Results | Mga resulta | DR:219/235 | R | D8 |
| result kinds | reuse `careKind.*` (DR:248/249 = MC:345/346) | | | R (C17) | D8 |
| gConsults | Consultations | Mga konsultasyon | DR:219/235 | R | D8 |
| consult, nextLabel, empty | reuse `myCare.consult`, `myCare.nextLabel`, `myCare.empty` (identical) | | DR:219/235 | R | D8 |
| gWeight | Weight | Timbang | DR:225/241 | R | D8 |
| wtUp, wtDown, wtSame | reuse `myCare.*` (identical) | | DR:225/241 | R | D8 |
| gHome | People they live with | Mga kasama nila sa bahay | DR:225/241 | R | D8 |
| homeText, `{c}` words | reuse `myCare.homeText`, `careChecked.*` (identical) | | DR:225/241; CJ:18/22 | R | D8 |
| noteH | Add a note | Magdagdag ng tala | DR:220/236 | R | D8 |

The weight is `toFixed(1) + ' kg'`, and times are "7:00 AM" in both languages (DR:271, :346). These are formats.

**The sheets** (DR:147-197)

| Key | EN | FIL | Source | Markers | Slice |
|---|---|---|---|---|---|
| save, cancel | reuse `myCare.save`, `myCare.cancel` (identical) | | DR:224/240 | R | D9 |
| close | Close | Isara | DR:224/240 = MC:314/333: a new `myCare.close`, used by both pages | R | D9 |
| fNotes | Note for this visit | Tala para sa pagbisitang ito | DR:220/236 | R | D9 |
| fNext | reuse `myCare.fNext` (identical) | | DR:220/236 | R | D9 |
| eNote | Write a note first. | Sumulat muna ng tala. | DR:220/236 | R | D9 |
| fHow | How did you reach them? | Paano mo sila nakausap? | DR:225/241 | R | D9 |
| fFollowNote | What was agreed | Ano ang napagkasunduan | DR:225/241 | R | D9 |
| eFollow | Write what was agreed. | Isulat ang napagkasunduan. | DR:225/241 | R | D9 |
| ansH | Answer the question | Sagutin ang tanong | DR:225/241 | R | D9 |
| fAns | Your answer | Ang iyong sagot | DR:225/241 | R | D9 |
| eAns | Write an answer first. | Sumulat muna ng sagot. | DR:225/241 | R | D9 |
| tabMine | Show my code | Ipakita ang aking code | DR:221/237 | R | D9 |
| tabScan | Scan their code | I-scan ang kanilang code | DR:221/237 | R | D9 |
| codeNote | Patients scan this, or type the code, to share their record with you. | Iso-scan ito ng pasyente, o ita-type ang code, para ibahagi ang kanilang record sa iyo. | DR:222/238 | R | D9 |
| orType | Or type the patient's code | O i-type ang code ng pasyente | DR:222/238 | R | D9 |
| add | Add | Idagdag | DR:222/238 | R | D9 |
| eScan | Enter the patient's code. | Ilagay ang code ng pasyente. | DR:223/239 | R | D9 |
| qrAria (worker) | QR code for my health worker code | QR code ng aking health worker code | DR:221/237 | R | D11 |
| finder | Camera preview | Preview ng camera | DR:222/238 | R | D11 |

**My care: sharing** (`myCare`; MC:315-317/334-336)

| Key | EN | FIL | Markers | Slice |
|---|---|---|---|---|
| shareH | Who can see my record | Sino ang nakakakita ng aking record | R | D10 |
| shareNote | Only you and the health workers you add here. | Ikaw lang at ang mga health worker na idaragdag mo rito. | R | D10 |
| since | Sharing since {d} | Ibinabahagi mula {d} | R | D10 |
| stop | Stop sharing | Itigil ang pagbabahagi | R | D10 |
| shareCode | Enter a code | Maglagay ng code | R | D10 |
| codeLabel | Health worker's code | Code ng health worker | R | D10 |
| eCode | Enter the code your health worker gave you. | Ilagay ang code na ibinigay ng iyong health worker. | R | D10 |
| showQr | Show my QR code | Ipakita ang aking QR code | R | D11 |
| qrTitle | My sharing code | Aking code sa pagbabahagi | R | D11 |
| qrAria | QR code for my sharing code | QR code ng aking code sa pagbabahagi | R | D11 |
| qrNote | Show this to your health worker. They scan it or type the code. | Ipakita ito sa iyong health worker. Iso-scan nila ito o ita-type ang code. | R | D11 |

`myCare.eCode` is a new key. `account.eCode` is another string, "Enter your invitation code." (AC:153), in another export.

**The ways in**

| Key | EN | FIL | Source | Markers | Slice |
|---|---|---|---|---|---|
| myCare.goDoctor | Open My patients | Buksan ang Aking mga pasyente | MC:303/322 | R | D7 |
| account.goDoctor | Open My patients | Buksan ang Aking mga pasyente | AC:155/169 | R | D7 |

The tab stays "My care" for every role (DR:37, :145 mount the header and footer with `current="care"`; SH:66, :70). `careChrome` doesn't change.

**Already in the dictionary, first reachable in phase D:** `myCare.qAns` "Answered by {who} on {d}." and its fallback `myCare.hw` (MC:319/338; `MyCare.tsx:949-953`). They show once a worker answers.

### 3.3 Strings in the design that phase D doesn't show

- **demo** "Preview only: these are sample patients, not real people." (DR:225/241; DR:62, :90). Untrue in the real build, as B11 held for MC's and AC's (CP:1005-1009).
- **scanDemo** "Test version: adding by code isn't connected yet." (DR:223/239; DR:284). Phase D connects adding by code.
- **byYou** "Note from a health worker" (DR:219/235). It is the prototype's fallback when the session has no name (DR:282); every real worker has one (DB11). W14 carried.
- **The prototype's share name** `'Health worker (' + code + ')'` (CJ:204), EN only. The real list shows the worker's name.
- **Codes and sample data:** `LCP-0817` (DR:314; CJ:44), `TBPH-0000-0000` (MC:450), the 8-digit format (CJ:201), and CJ:42-95's sample people, clinic, medicines and notes. Data, never copy.
- **AC's `worker` "Health worker"** (AC:155/169; used at AC:186) and **rShortD** (AC:150/164): never shipped (CP:882; B19).
- **remind and remTime** (MC:306/325): N5.
- **The `view` switch** (DR:200; R:56).

### 3.4 Strings phase D needs that no source gives (the builder writes none), by slice

Numbered from W35:
- W3, W31 and W32 are defined nowhere (grep of `docs/`, `_handoff/`, `src/`, `tests/` and `scripts/` finds W1, W2, W4 to W30, W33 and W34 only);
- W33 and W34 stay as they are (JR:429).

**Kinds**
- **new:** nothing exists.
- **reuse?:** an approved string may fit. Where a precedent exists, the slice shows it meanwhile and the lead confirms, as W21's reuse was confirmed (DEC:65). Otherwise the slice has an `owner` slot meanwhile.
- An `owner` slot is empty text, and it blocks the alpha in the gate. The slice still ships, as C7 did. A **control or step** with no words is held, as DQ2 says.

**D7: My patients' page and the ways in**

| # | Kind | Needed for | Meanwhile | Cite |
|---|---|---|---|---|
| W35 | new | The FIL description of `/fil/care/patients` | `owner` slot, as W8 was (MC3 answered it) | DR:26 is EN only |
| W36 | new | An unverified or suspended health worker on My patients (403 `not_verified` or `suspended`). DR has no state: it checks the role only (DR:294) | h1, the `owner` slot, the emergency line, Log out: as W4 on My care | `access.ts:95-96`; T5 at P:933 |
| W37 | reuse? `myCare.safety` | The emergency line on My patients. P:789 names "the preview's `safety` string" for every signed-in page; DR has only the footer's "Emergency? Call 911." (SF:15). `safety` speaks to a patient ("your doctor's advice") | Shown (B18's precedent; C10 put it on My care's worker view) | P:789; R:65; BP:124; C7 |
| W38 | reuse? `account.eLogout` | Log out failing on My patients | Shown, as My care does (JR:360) | MC1's W29 |
| W39 | reuse? `myCare.offline` | The care offline page reached from `/care/patients`. Its line says "My care needs the internet to show your record." (MC2), and a worker has no record | The existing page, served for every care path (`src/sw-care-first.ts:15-25`) | MC2; P:849 |

**D8: the list and the record**

| # | Kind | Needed for | Meanwhile | Cite |
|---|---|---|---|---|
| W40 | reuse? DR's errText | A record that fails to load in the detail pane. errText says "The list didn't load" | errText and Try again: the designed failed state (B21) | DR:212; P:741 |

**D9: the sheets and Add a patient**

| # | Kind | Needed for | Meanwhile | Cite |
|---|---|---|---|---|
| W41 | reuse? `myCare.eSave` | A save that fails in any My patients sheet, and in My care's code sheet: network, 5xx, 400, 413, 415, or an unexpected 404 or 409. MC1 defines W1 as "a save that fails in a sheet" | Shown | DEC:45 (MC1, W1) |
| W42 | reuse? `myCare.eTooLong` | Text too long: a note (2000), what was agreed (1000), an answer (1000) | Shown, with `{max}` | DEC:47 (MC1, W5); 0004:81; 0005:58, :83 |
| W43 | new | Answering a question someone already answered (409) | `owner` slot; the sheet keeps what was typed | P:746 |
| W44 | new | A patient code that is wrong, expired, used or malformed (404 or 422). eScan covers a blank field only | `owner` slot | P:740; T6 at P:940-943; DR:223 |
| W45 | reuse? `account.eLocked` and `eLocked1` | Too many tries: 10 lookups an hour, or redeeming locked after 5 failures (429 with `Retry-After`). eLocked says "wrong tries" | `owner` slot | P:768; DEC:51-52 |

**D10: My care's sharing card and code sheet** (W46 and W47 are DQ2's)

| # | Kind | Needed for | Meanwhile | Cite |
|---|---|---|---|---|
| W46 | new, a step | The preview step: the words above the worker's name and facility, and the confirm control's label | The code sheet held (DQ2) | P:728; T5 at P:934; MC:386 |
| W47 | new | Telling the patient, before sharing, what a health worker will see (T23). Possibly the DPO's (decision 5), as W33 is | `owner` slot on step 2 | P:1047 |
| W48 | new | A worker code that finds no one, or a worker not verified or suspended (404), or a malformed one (422). eCode covers a blank field only | `owner` slot | P:728-729; T5 at P:933; MC:316 |
| W49 | reuse? `account.eLocked` | Too many previews or shares (429) | `owner` slot | P:768 |
| W50 | reuse? `myCare.eMark` | Stop sharing failing (network or 5xx). A failed Remove shows eMark, the lead's call (JR:406) | `owner` slot | P:730 |

**D11: QR and the scanner**

| # | Kind | Needed for | Meanwhile | Cite |
|---|---|---|---|---|
| W51 | new | A line telling the patient that their code works once, for 10 minutes. qrNote says nothing of it, since the design's code was permanent. No "new code" control or expired state is needed: the sheet renews the code before it expires (DB8) | `owner` slot | P:731; T6 at P:940; CJ:198-203; 13.12 at P:1285-1288 |
| W52 | reuse? `myCare.eMark` | Getting the patient's code failing (network, 5xx) | `owner` slot | P:731 |
| W53 | new | A scanned QR that isn't a TB PH code. The plan's EN only: "That isn't a TB PH code." (no FIL) | `owner` slot | P:840 |
| W54 | new | The camera: permission refused, no camera, or the decoder failing to load. The typed field stays | `owner` slot | P:837-841; H:225 |

**Only if the lead wants the control** (built as API only, 1.2; no slice needs them)

| # | Needed for | Cite |
|---|---|---|
| W55 | Replacing a worker's code: the control, the warning that the old code stops working, the result | P:738; T6 at P:942 |
| W56 | A health worker ending a share: the control, any confirmation, the result | P:742 |
| W57 | A health worker adding or ending a patient's medicines. My care's `addM`, `fMed`, `fAmount`, `fTime`, `fNote`, `eMed` and `remove` exist | P:747-748; H:280; P:44 |
| W58 | Log a check-in's time (N9, C18). The plan's EN only: "When did you reach them?" | P:1233; P:1264; P:496 |

**Carried, not renumbered**
- **W14, who entered it** (CP:911).
  - Closed for notes by the design's own channel: a note's `seen_by` is the worker's name, which My care shows as the entry's title (DR:282; MC:424; DB11).
  - Closed for answers, by "Answered by {who} on {d}." (built).
  - Open only for a stage or a medicine set by a worker, which the design doesn't label. No phase D slice needs it.
- **Doctor-dependent:** a "two in a row" reason (C9) or a "ran out" reason (C14) would need wording only if the doctor says yes.

---

## 4. Decisions

### 4.1 Decisions that block a slice: send these now, then build D1 to D9

**DQ1. The QR library. Blocks D11 only.**
- **What the plan picks** (P:824-832): `qr` 0.7.2 by Paul Miller.
  - Licence "MIT OR Apache-2.0", no dependencies, published 28 Sep 2026.
  - About 5.4 KB gzipped for the encoder, and 7.3 KB for `qr/decode.js`.
  - It is in neither `package.json` (root `:29-40`; `worker/package.json`).
- **Where it would go, and why that matters:**
  - Phase B put its one dependency in `worker/`'s own package, so that "the site's package.json and lockfile stay as they are" (`worker/package.json`'s description; JR:84-87).
  - `qr` can't go there: the root Astro build bundles the islands. A yes makes it a dependency of the public site's `package.json` and lockfile, exact, though no public page imports it.
  - It would be the branch's first change to the root lockfile (JR:12). Every fresh-folder check then needs `npm ci` from the new lockfile.
- **How it would be vetted,** as phase B vetted Better Auth (JR:199-200):
  - resolved with `--before=2026-11-09`, which T22's two weeks allow (P:1043), and `--ignore-scripts`;
  - the lockfile diff adds that one package, from registry.npmjs.org, with an integrity hash and no install script;
  - `npm ci --ignore-scripts` and `npm audit`, each through the guard;
  - then the public `dist/` and gate proof in the same folder.
- **The no-dependency alternative:**
  - **Drawing:** port `tbph-qr.js` (QR:1-5: version 1, error correction L, byte mode, mask 0, up to 17 ASCII characters) to `src/lib/care/qr.ts`. `TBPH-XXXX-XXXX` is 14 characters, so it fits.
  - **Scanning:** `BarcodeDetector` only, where the browser has it. The typed field is always there (P:841).
  - **What it saves:** the site's `package.json` and lockfile stay as they are, and nothing new is downloaded.
  - **The costs:** the design calls that encoder a placeholder ("The production build should use a maintained QR library", QR:3; R:37; H:208), so it would be replaced before production. Phones without `BarcodeDetector` would get the typed field only; which phones have it is unverified (P:837).
- **Recommended:** `qr@0.7.2`, as the plan picks. Neither is built until the lead answers.

**DQ2. The share preview step. Blocks D10's code sheet only** (D10's card, list and Stop sharing go ahead).
- **The conflict:**
  - the plan and T5 require the patient to see the worker's name and facility before sharing (P:728; P:934);
  - the design's sheet has one field and shares on Save (MC:386, :433; CJ:204). It has no step, no words and no confirm control for a preview.
- **Recommended:**
  - two steps in the one sheet. Step 1 is the design's field and Save. Step 2 shows the name and facility with W46's words and a confirm control, and W47 if T23's notice belongs there;
  - Cancel throughout;
  - built once W46 arrives. Meanwhile the card ships without the code sheet.
- **The alternative:** the design's one-step sheet with no preview. It drops T5's mitigation.

### 4.2 Defaults the builder takes and reports (cited; none needs new copy)

**Access**
- **DB1. `SHARED` answers 404 to every worker who isn't verified, active and shared with that patient.**
  - The sources: P:683 ("Otherwise **404**"); T1's test at P:902; T5's test at P:937; http-A13, "left for phase D: SHARED's 404" (RV:36-37).
  - 5.5's order is kept: the role first, then status and the share together (P:774).
  - The share check is a step after `admit`, with the database and `{pid}` (D3).
  - `WORKER` routes keep 403 `not_verified` and `suspended`, as built (`access.ts:95-96`). That fits T5's "can't redeem".
- **DB2. Patients and admins on `WORKER` and `SHARED` routes get 403 `wrong_role`.** T14 allows "404 or 403" (P:993), and nothing is looked up before the role check.
- **DB3. A suspended worker's shares stay in place and stop answering,** since `SHARED` reads the status on every request (P:759; `access.ts:56-77`). There is no un-suspend route (`routes/index.ts:71-78`).
- **DB4. The `PatientScope` type test is added in D3,** next to the text search (P:1088; RV:30-31). D3 makes a second maker of scopes.

**Sharing**
- **DB5. Repeats and stops need no copy.**
  - Sharing with a worker already shared (by code or by redeem) answers 200 with the existing share. The prototype treats it as done (CJ:204), and the patient's code is still spent.
  - Stopping a stopped share answers 409 `already_stopped`, and another patient's share 404. The page refetches on either, as B21 does for doses (CP:1027).
  - A redeemed patient's record opens.
- **DB6. A malformed code gives 422 `validation`.** A well-formed code that finds nothing live, or finds a worker who is unverified or suspended, gives 404. The reply is the same whichever it was (T6, P:942).
- **DB7. The sharing-code counts live in a new 0006 table, `share_tries`** (P:768-769 puts them "in D1"; 0006's SQL has nowhere for them).
  - Its shape: `user_id` (the key, cascading from `"user"`), `window_start`, `lookups`, `failed` and `locked_until`.
  - Preview, share and redeem each count one lookup first (data-A1's pattern, `guard.ts:54-73`); over 10 in the hour gives 429.
  - A well-formed failed redeem counts toward 5; the 5th locks redeeming for an hour; a success clears the count.
  - Neither `login_guards` (keyed on a phone HMAC, 0002:61-68) nor `code_sends` (a fixed purpose CHECK, 0002:72) fits.
  - Retention: phase E (decision 5). Plan 3.2 changes to match in D13, as phase B's 0002 changes did (JR:47-49).
- **DB8. The patient's code is the plan's, one use and 10 minutes** (P:731; T6; 13.12 at P:1285-1288), not the design's permanent code (CJ:198-203).
  - It is fetched when the QR sheet opens. While the sheet stays open, a new one is fetched shortly before `expires_at`, so the sheet never shows a dead code and needs no new-code control or expired state.
  - Issuing one expires the patient's unused codes in the same batch, with an index on `patient_id` added to 0006.
  - Issuing has no limit of its own (5.4 states none). The renewal makes about six an hour while a sheet stays open.
- **DB9. A share shows the worker's display name and facility id** (P:728).
  - The page names the facility from the site's own `/data/facilities.json` (`src/lib/core/data.ts:7`; rows have `id` and `name`, `facility.ts:13-16`), which every build precaches (`build-sw.mjs:55`).
  - `workers.facility_id` is "the site's place id" (0002:33).
  - The Worker keeps no facility names.
  - Shares whose worker is suspended stay listed, so the patient can still stop them.
- **DB10. Workers' codes stay in plain text** (0002:34), as phase B built them and the lead accepted.
  - T6's test, "codes in D1 are not the codes shown" (P:943), holds for patients' codes, which are HMACs (P:515).
  - Hashing workers' codes would mean showing a code only once, against DR:179-185's "Show my code" at any time.
  - Reported as a new open point in D13.
- **DB32. A share is with a person, a health worker's own account** (N4's default, P:1228, taken by V36).
  - The design's worker code is a clinic's, `LCP-0817` (CJ:44, :54; DR:314). It gives way: every worker has their own `share_code` (0002:34; `people.ts:81`).
  - The list names the person, from `profiles.display_name`.
- **DB33. codeNote ships as the design wrote it:** "Patients scan this, or type the code, to share their record with you." (DR:222/238).
  - My care has no scanner. A patient types the code (MC:230, :433); only My patients has the camera (P:836; `headers.ts:14`).
  - A phone's own camera app reads the bare code as text (P:834), which is the one way a patient "scans".
  - The line is the design's wording, so it ships verbatim and the mismatch is reported. If the lead wants it changed, it becomes a W item.

**Audit**
- **DB11. A health worker's note** is a consultation dated today, with `place` null, `seen_by` set to the worker's display name, and `author_role` `worker`.
  - This is DR:282's `who: ses.name`; My care shows it as the entry's title (MC:424).
  - Its next visit becomes the patient's, as B7 has it (CP:998; `db/care.ts:317-319`).
  - Every worker write also bumps `patients.updated_at`, as CJ:106's `touch` does, so "Last updated" moves with it (DR:100).
- **DB12. Replacing a worker's code is audited as `share_code_replaced`,** added to 0003's CHECK and `AUDIT_ACTIONS`.
  - No action of the 30 fits (0003:16-23).
  - 0003 may still change (0003:7-8), and `name_changed` was added the same way (0003:2-3).
- **DB13. What is audited:**
  - the record view as `record_viewed` with `patient_id` (P:741);
  - each list load as one `record_viewed` row with no `patient_id` and target `workers:{id}`. P:312 audits "every health worker read"; the shares table's created and revoked times say whose rows a load showed; one row per load keeps writes down (P:91; P:312);
  - every worker write (`note_added`, `stage_set`, `checkin_added`, `answer_added`, `medicine_added`, `medicine_ended`);
  - the patient's sharing (`share_added`, `share_revoked`, `patient_code_issued`) and a redeem (`patient_code_redeemed` and `share_added`).
  - **Targets:** `shares:{id}` for every `share_revoked`, which RB:171 replays after a restore. No code or HMAC goes in any target (`audit.ts:27`).
  - **Not audited:** previews and failed redeems. No action fits, and `share_tries` counts them.
  - B9 stands for the patient's other writes (JR:128).
  - The audit statement joins its change's batch through an optional list of extra statements on `db/care.ts`'s writes.

**The rule**
- **DB14. Check-ins and answers.**
  - A check-in sets `contacted_at = logged_at = now` (P:496; N9 open, W58, C18) and `worker_name` to the caller's display name.
  - Its route answers with the new `status` and `reasons` (P:745), from the same function. P:551's "only" is read as "only in the Worker".
  - An answer sets `answered_by_name` to the worker's display name. My care shows it in "Answered by {who} on {d}." (`MyCare.tsx:952`).
- **DB15. The rule's windows are named constants in `labels.ts`, all [REVIEW]:** `RULE_DAYS` 7 (C8), `RULE_MISSED` 2 (C4), `FLAG_DAYS` 3 (C10), `COMPLAINT_DAYS` 7.
  - `RULE_DAYS` is separate from `WINDOW_DAYS` (`labels.ts:39`), the patient's window for explaining a missed day, so C8's answer can change one without the other.
  - The rule reads a day's superseded feelings too (P:577). Every read in `db/care.ts` filters them out (`:118`, `:120`), so D5's read is the rule's own.
- **DB16. The rule at every stage, as the prototype has it** (P:1240, marked [REVIEW]; C12 in 4.3).
  - **No stage row:** the patient gets the rule (`check` or `ok`). CJ:154-159 lets no stage fall through to the rule. The list shows no stage text for them (D3).
  - **`open`:** worked out at every stage, as the prototype's `reason().open` is (CJ:160-174). Status stays `new` or `done` by stage (P:584-587).
  - **The why line** follows `open`, so a `new` or `done` patient can show it beside a grey status, as DR:83 and :304 do.
  - **The line follows DR:304:** while `open`, it shows whyMissed when `W` has 2 or more missed days, and whyFeel for the flagged items in the flag window. The plan checks each condition against the last check-in on its own (P:581-583), so after a check-in clears the missed days, a later flag reopens the line with "Missed {n}…" too. Reported under C4 in 4.3.
  - **`reasons` for everyone,** since the "Reported a problem" chip counts complaints whatever the status (CJ:166-168; DR:305-306).

**The pages**
- **DB17. `/me` gains `suspended` for workers,** as `GET /worker` has it (`routes/worker.ts:13-14`). goDoctor and the redirect show only for a verified, active worker; a suspended one gets W4 on My care.
  - Today `/me`'s `verified` ignores suspension (`routes/me.ts:17`).
  - Suspending leaves `verified_at` set (`db/people.ts:216`).
  - So My care shows a suspended worker the worker view (`MyCare.tsx:183`), against its own comment (`:5-7`) and JR:357.
- **DB18. The list's days** are the 7 Manila dates ending today, and the record's the 14 ending today, from `record.ts`'s `days()` (DR:82, :119).
  - Today never counts as missed while it is open (P:570).
  - weekSum's `{n}` and `{m}` are complete and counted days, as CJ:142-147's `summary` counts them.
  - The 7 and 14 are display windows. The rule's `W` is `RULE_DAYS`.
- **DB19. The list's order and chips.**
  - Order: `check`, `ok`, `new`, `done`, then name by code point (CJ:175-179), worked out in the Worker.
  - Chips: All; Needs a check-in (status `check`); Reported a problem (any complaint but `fine` in 7 days); On track (status `ok`) (DR:305-306).
- **DB20. The record's groups and limits.**
  - DR:349's order. Feelings and weights show the newest 5, with the weight change measured from the first weight (DR:337, :339, :346).
  - Missed days over 14 days (DR:340).
  - The other lists show the newest 50, as B20 (CP:1026).
  - Retracted entries are left out. Medicines are the current ones.
- **DB21. API only, as B8** (CP:999): the worker's medicine routes, ending a share, and replacing a code.
  - P:44 leaves "Suggested next" items out of version 1, and H:280 lists worker medicines among them, against P:747-748 and decision 4's "both" (P:1216). Reported as an open point in D13.
- **DB22. Load failures and 404s.**
  - Any failure to load the list shows the designed failed state (B21; DR:50-56). 401 shows the gate.
  - A 404 on the record or a write refetches the list; the patient leaves it, and a phone shows the list. No copy.
- **DB23. Getting to My patients.**
  - The tab stays "My care" for every role (DR:37); a worker reaches My patients through My care's goDoctor (MC:69-75) and the account panel (AC:215).
  - A verified, active worker's log-in goes to My patients (AC:187).
- **DB24. The gate** (DR:57-63) shows for anyone signed out, a patient or an admin, as DR:295 has it. No W item.
- **DB25. Not shown:** DR's demo line and scanDemo (B11's precedent).
- **DB26. The chosen patient lives in the island's state,** never the URL. `care-hygiene.test.ts:27-30` bans `URLSearchParams`, and P:659 keeps ids out of URLs except as random path ids.
  - No history entry, as DR has none (DR:316).
  - On a phone, the back control returns focus to the list's h1. DR:316 drops it.
- **DB27. `serve-dist.mjs` learns `! Name` lines** (drop that header for the path), so `/care/patients` can be served locally (D7). It is a test tool, and no public `_headers` has such a line.
- **DB28. `useStyle`, `Bar` and `Spark` move to `src/islands/care/parts.tsx`,** so both islands share them (`MyCare.tsx:105-136`).
- **DB29. The scanner** (P:836-841; T7).
  - Tapping "Scan their code" is the tap that starts the camera.
  - The camera stops when the tab or the sheet closes.
  - Only `TBPH-XXXX-XXXX` is accepted. The client's pattern is tied to `worker/crypto.ts:24-26` by a test.
  - The typed field is always there.

**Tests**
- **DB30. API test numbers stay in `+63900000000n`.**
  - A new worker on `phone(0)`, the only free number. Patient A on `phone(1)` through `patientCookie`.
  - The many-caller matrix runs on the unit tests' SQLite world, where the ten numbers fit nine accounts.
  - So `run.sh:114`'s T10 scan needs no new pattern.
  - Numbers 4 and 6 must keep having no account: `UNLISTED` (`auth.test.ts:8`), `SPARE` and `UNKNOWN` (`admin.test.ts:8`; `guards.test.ts:29`).
- **DB34. One API file for phase D, `tests/api/sharing.test.ts`,** grows from D4 to D6, with its own state handled:
  - **Making the worker:** a `workerCookie(admin, number)` helper joins `tests/api/helpers.ts`. It invites, signs up, verifies and logs in, as `admin.test.ts:18-81` does inline, and logs in if the account exists, as `patientCookie` does (`:157-161`).
  - **The limits:** the 429 tests use up patient A's lookups and the worker's redeem tries for the hour. Afterwards they clear `share_tries` through `write()` (`helpers.ts:97-105`), the one seam that changes D1 from outside.
  - **Order:** the PIN-reset and rename tests (T1, T5) run last in the file, since they leave the worker on `OTHER_PIN` and unverified.
- **DB35. `SHARED` is tested on the SQLite world, not `fakeDb`.** `fakeDb` answers every `first()` with the same row (`tests/unit/care/fakes.ts:10-18`), so it can't model a share lookup after `loadCaller`. `care-routes.test.ts:21-54`'s `world()` is the model, with workers in every state and shares added.
- **DB31. The rule's absence from `dist/`** is checked on a care build by D12's spec, for `needsCheckIn`, `FLAGGED` and the flag array literal (P:640 as B17 narrowed it, CP:1022-1023).

### 4.3 For the doctor, through the owner: report only, never resolve

Phase D computes or shows these. The build keeps the prototype's behaviour, marked [REVIEW] (P:1240). V36 leaves them with the doctor (DECm:44).

**The rule** (C4, P:1248)
- **Its constants:**
  - C8: which seven days `W` covers (example F);
  - C10: whether a flag ages out after three days with no check-in (example D);
  - C11: re-adding a flagged complaint raises it again (as built, P:578);
  - C13: one missed dose makes a missed day.
- **The why line** (C4): it shows both reasons whenever the rule is open, as DR:304 does, though the rule checks each condition against the last check-in on its own (P:581-583; DB16).
- **C9:** "two in a row" is not shown.
- **C12:**
  - no rule at screening or testing;
  - **new in phase D:** a patient with no stage gets the rule (DB16);
  - **new in phase D:** as the prototype shows it, a patient at screening, testing or completed can carry a red "Missed …" or "Reported: …" line beside a grey "Not on treatment yet" or "Completed" status (DR:304; DB16).
- **C14:** "I ran out of medicine" raises nothing on its own.
- **C15:** today's dose only.
- **C18:** a check-in's time is its save time (P:496; N9).
- **C19:** a patient's own "Treatment completed" stops the rule, as a health worker's does.
- **13.32** (P:1308): a medicine removed today leaves an unmarked dose that becomes a missed day at midnight, which can now raise "Needs a check-in".

**Lists and copy the health worker now sees**
- C1: the complaint list, and the flagged two. "Reported a problem" counts every complaint but `fine`, while the why line names the flagged ones only.
- C3: the missed-dose reasons in "Missed doses".
- C6: the stage names, on which `new` and `done` depend.
- C16: "month {m} of {t}" and "Day {d} of {t}" on 30-day months against 6.
- C17: the result kinds.
- C7: every line, including the emergency line on My patients (W37) and the status labels.

**Carried from CP 4.3:** pack L6 asks for telling a health worker "right away" about a bad rash, numbness or vomiting that won't stop (pack:134/140). The flag list flags only `yellow` and `vision` (`labels.ts:21`), so those complaints raise no check-in on their own.

---

## 5. Risks

1. **The public build stays byte-identical with `TBPH_CARE` unset.**
   - **D1 to D6 can't change it:** `worker/`, `migrations/` and `tests/` aren't in the Astro graph, and nothing in `src/` imports `worker/` (`care-hygiene.test.ts:32-34`).
   - **D7 to D11 must not.** The care pages are injected only with the switch (`astro.config.mjs:83-84`), so their islands and imports never reach a public build.
   - **The risky files are shared:**
     - `astro.config.mjs` (D7);
     - the scripts the public build runs (`launch-check`, `check-links`, `care-assets` in D7);
     - the lockfile (D11);
     - `src/lib/core/*`, which D10 doesn't import: it fetches the facility list by path, so no chunk is shared with public pages.
   - **Keep these unchanged:** `src/lib/i18n.ts`, `src/ui/*`, `src/lib/sheet.ts`, `tokens.css`, `global.css`, `chrome.css`, `ui.css`, `chrome.ts` and `src/lib/offline.ts` (CP:1053-1061).
2. **The gate's output.**
   - A new export outside `CARE_DICTS` counts in the public verdict (`launch-check.mjs:64`, `:138`). `myPatients` (D7) and `careHow` (D8) join it in the commit of their first string.
   - `readBuild`'s shape doesn't change (CP:1069).
3. **Fresh-folder checks.**
   - No unit test may load `better-auth` (`hygiene.test.ts:31-40`). The new route files must not import `worker/accounts.ts` or `worker/index.ts`; unit tests reach the router through `makeApp(ROUTES, …)` with `fakeAccounts`.
   - If DQ1 is yes, the fresh folder needs `npm ci` with the new lockfile before `npm run check`, since the islands import `qr`.
4. **The precache and budgets.**
   - 61 entries, with the alpha at 59 (JR:416). The new pages stay out of the precache only through `CARE_PAGES` (D7). Left out, the Patients island and the QR chunks would be precached and break the budget.
   - 60 KB of gzipped JS per page: the Patients island is the largest care island. The QR encoder loads lazily (D11); recount at D8, D9 and D11.
   - Check plus My care stays over the budget, recorded at P:1309 (13.33).
5. **The CSP.**
   - DR carries many inline styles, three of them dynamic (DR:109, :113, :173); all become classes or CSSOM.
   - The camera preview is a `MediaStream` on a `<video>`, under `default-src 'self'` with no `media-src` (`astro.config.mjs:147-165`). A stream set as `srcObject` is likely outside the CSP's fetch checks, but this is unverified. D12's fake-camera test shows any violation, since the fixtures fail on one.
6. **D1 specifics.**
   - **Unverified on D1:** the partial-index upsert `ON CONFLICT (patient_id, worker_id) WHERE revoked_at IS NULL`. SQLite supports it, and D4's API test checks it on workerd before any page depends on it.
   - `Db.batch()` has no `meta` (`worker/db/d1.ts:14`): use `RETURNING` and check lengths. Never let a UNIQUE error escape as a 500 (CP:1102).
7. **The routes table and the stubs move together.**
   - `router.test.ts:48-86` pins the table in order.
   - The matrix's parity test pins every route (D6).
   - The e2e stub's blanket 403 (`tests/e2e/care/api.ts:114`) must learn the worker routes (D7, D12).
8. **The camera header can't be checked locally.**
   - `serve-dist` gets `! Name` support (D7), but whether Cloudflare honours it is unverified (P:842; JR:228).
   - `post-deploy-check` doesn't visit care pages (code map 4.10) and needs a deploy, which is the owner's.
9. **Real phones.** `BarcodeDetector` coverage, the scan itself, and the list's speed on a low-end Android are 8.6's owner-run checks (P:1128, :1134). The free-plan rows read for the list need the alpha's metrics (8.5).
10. **Heavy jobs.**
    - **Per Worker slice:** the API suite (D3 to D6) and `npm test`.
    - **Per page slice:** two public builds (one if the 9e48e7c `dist/` is reused), a care build and the fresh-folder checks.
    - **Plus:** `test:care` at D0 and at every slice from D7 to D12.
    - One at a time, through the guard.
11. **Stale lines a picker-up might trust.**
    - `CLAUDE.md:6` still says My care is "a plan only for now (V28)".
    - P:3-6 still says "Nothing in it is built".
    - 0004:1 and 0005:1-2 say "not yet run".
    - V36 is on main only (DECm:29-49).
    - D13's JR section names each one. The builder edits none of `CLAUDE.md` or `docs/decisions.md`.
12. **Migrations change only until applied outside this Mac** (0003:7-8; 0004:10-11). Nothing has been applied there (JR:47).
