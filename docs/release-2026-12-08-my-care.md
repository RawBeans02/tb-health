# V1.2.0: My care's pilot build on the test version, 8 December 2026

The lead's record of the V1.2.0 release: the owner's decision, what shipped, the evidence, and the way back.
- **My care's test version** is the private alpha: a Cloudflare Worker with its own database, on made-up records only (MC29). Its address isn't in the repository.
- **Times** are the Mac's clock, Philippine time.

## The owner's decisions

- **"Yes, ship both"** (8 Dec 2026, typed in Acc Admin's chat at about 12:13), to "Ship both TB updates: "Yes, ship both", "Only V1.2.0", or "Not yet"?".
  - For V1.2.0 it covers the push of `build/18-my-care` and the test version's redeploy.
  - The same yes shipped V1.3.0 to the website (R7, on `main`'s line).
- **What it ships:**
  - batch 20 part 1, which the lead approved on 6 Dec;
  - part 2, D2, D3 and D4: the owner's "Yes, add them" of 7 Dec (MC37).

## What shipped

`build/18-my-care` moved from 70db2ff (batch 19, on the test version since 5 Dec) to 68d37f3, a fast-forward of 9 commits with no merges.
- **Batch 20 part 1:**
  - 3d75c2f: a row in My patients says today's doses aren't marked yet, instead of "No doses due";
  - 757fa3e: when My care is down, My patients' list shows W30's line instead of blaming the connection;
  - 7ee65cb: a refused retract doesn't move "Last updated";
  - c2d7bee: MY-CARE-PLAN states that log-in codes are bounded by the per-number limits (docs only).
- **MC37,** e956955 (docs only).
- **Part 2:**
  - D3, da26756: the emergency line also shows beside How I feel and Questions, on My care's failed view and on the offline page;
  - D4, c9e8574: each medicine and visit says who added it, in My care and My patients;
  - D2, 5a844cc: a patient can't move off "Treatment completed".
- **The lead's test-only commit,** 68d37f3: the worst case shows who added each entry. `dist/` doesn't change.
- **No migration and no config change** since 70db2ff.

## Evidence

- **The builder, at 5a844cc:**
  - the full unit suite: 4,175 passed;
  - the Worker's types;
  - the full API run: 99 passed, plus the scheduled arms, with T10 clean;
  - `check`: 0 errors;
  - care, patients, idle, correct and worst, on Chromium and WebKit;
  - care-real on Chromium, with T10 clean;
  - `dist/`: the plain sample is the same as at c2d7bee, and the test version's build differs only in My care's and My patients' files, the offline pages and `sw.js`.
- **The lead, at 68d37f3:**
  - worst on Chromium and WebKit: 4 and 4 passed;
  - the @phone tests on `care-iphone` and `care-pixel`: care 5 passed and patients 9 passed on each;
  - the full unit suite: 4,175 passed;
  - `check`: 0 errors, 0 warnings, 5 hints.
- **The scan:** Acc Admin scanned the 9 commits of 70db2ff..68d37f3 on 7 Dec, none scanned before, and found them clean:
  - one identity, the same as `main`'s; the only emails are the Co-Authored-By lines;
  - no id-like or secret-like strings and no phone numbers in the added lines;
  - the Worker configs' id keys unchanged; no binaries, nothing under `deploy/`.

## The release

- **The push,** by Acc Admin at 12:17:04: `build/18-my-care` 70db2ff to 68d37f3, by exact SHA, fast-forward only. `main` stayed at c6d85a7 until V1.3.0's push.
- **The redeploy,** by Acc Admin as `docs/RUNBOOK.md` section 4 says, live at 12:47:10:
  - a fresh clone of `build/18-my-care` in a new folder, stopped unless it was 68d37f3;
  - the Worker's packages, the config, and the build under the memory guard (My care on, Check off, not production);
  - no migration to apply, and sessions kept;
  - Worker version 02006006.
- **Checked:**
  - by Acc Admin: the deploy history names 68d37f3, the deployed SHA is 68d37f3, and `/api/v1/health` answers 200 with `no-store` and `nosniff`, and no CORS;
  - by the lead at 12:48, signed out (the lead never signs in to the test version): the account page answers 200; the emergency line shows under the offline line, in English and Filipino; the live pages load the release build's code; the health check is fine.
- **Tagged** `v1.2.0` (annotated) on 68d37f3 at 12:49, on the lead's Mac. It is pushed to GitHub with this record.

## Known, not blocking

- **Part 2 against the real Worker:** its screens came from the test stub, and part 2 added no care-real test. The owner's three checks, while making the test accounts (HO4), cover it:
  - a medicine the patient adds shows "Added by the patient" in My patients, and "Added by you" to the patient;
  - after a health worker sets "Treatment completed", the patient sees "Your health worker records when your treatment is completed." and no "Update my stage";
  - the emergency line shows in How I feel and Questions.

  This record has no result for them yet.
- **E1** (the batch specs' decision 4) waits on the doctor (MC37).

## The way back

- A redeploy of 70db2ff (batch 19), as `docs/RUNBOOK.md` section 4 says. No migration lies between them, and the session-cookie rename (64647bd) is older than both, so sessions stay.
- `build/18-my-care` doesn't move back by itself. Whether to revert it is the owner's call.

## Docs changed with this record

- `docs/decisions.md` (MC38, and the lead's notes on MC11 and MC13)
- `docs/HANDOVER.md` (pushing doesn't deploy, "Rolling back" and the versions table)
- `docs/RUNBOOK.md` (section 4: each release's way back)
- `_handoff/JR-RESUME.md`
