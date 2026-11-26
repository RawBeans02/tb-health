# My care: each threat and its tests

Phase F, G7. Each threat in `docs/MY-CARE-PLAN.md` section 7.4 has a line here, with:
- its tests;
- what waits for the alpha, real phones or people;
- or why it has no test.

`tests/unit/care/threats.test.ts` holds this table to the plan. It fails if:
- a threat is missing here;
- a line names a threat the plan doesn't have;
- a cited file is gone;
- a cited test title is no longer in its file.

**Status** is one of four:
- **Tested**;
- **Tested in part**, with what is left and what it waits for;
- **Waits**, for the alpha, phones or people;
- **None**, with why.

**Tests** cite a file, then the words of a test's title or a comment in it.

| T | Threat | Status | Tests |
|---|---|---|---|
| T1 | SMS code theft and SIM swap | Tested | `tests/api/auth.test.ts` "spends a code after 3 wrong tries, so the right one then fails; a new code works (T1)"; `tests/api/auth.test.ts` "PIN reset (5.3, T1, spike-A3)"; `tests/api/admin.test.ts` "needs a verification again after a PIN reset (T1, data-A6)"; `tests/api/sharing.test.ts` "T1: after a PIN reset the shared record is 404 until an admin verifies the worker again" |
| T2 | PIN guessing and lockout | Tested | `tests/unit/care/rules.test.ts` "PIN rules (T2)"; `tests/unit/care/pin.test.ts` "the PIN hash (T2)"; `tests/api/guards.test.ts` "the PIN lockout (5.4, T2, T20, T24)" |
| T3 | Session theft | Tested | `tests/api/auth.test.ts` "sets the session cookie as 5.1 says: __Secure-, HttpOnly, Secure, SameSite=Strict (T3)"; `tests/api/auth.test.ts` "log-out (5.3, T3, T8)"; `tests/api/guards.test.ts` "sessions and their role's limits (T3)"; `tests/api/admin.test.ts` "ends a worker's session after 8 hours idle (T3)" |
| T4 | One patient's record reached through another's id | Tested | `tests/unit/care/access-matrix.test.ts` "lets in exactly the callers each rule names, and refuses the rest as the router does"; `tests/unit/care/access-matrix.test.ts` "gives 404 for another patient's ids under the shared patient's {pid}, and for a patient not shared (5.5, T4)" |
| T5 | A fake health worker | Tested | `tests/api/admin.test.ts` "is bound to its number: an open invitation fails for another one, and stays open (T5)"; `tests/unit/care/router.test.ts` "SHARED: a verified, active health worker with a live share, else 404"; `tests/api/sharing.test.ts` "T5: after a rename the shared record is 404"; `tests/e2e/care/sharing.spec.ts` "shows who the code names and their facility before sharing (DQ2, T5)" |
| T6 | Guessing or reusing a sharing code | Tested | `tests/unit/care/rules.test.ts` "codes (T6)"; `tests/unit/care/worker-view.test.ts` "redeeming a patient code (POST /worker/patients; 5.3, 5.4, T6)"; `tests/unit/care/worker-writes.test.ts` "ending a share, a new code, and the admin count (5.3; T6; DB12)"; `tests/api/sharing.test.ts` "replaces the code: the old one names no one (T6)" |
| T7 | QR abuse | Tested in part: real scanning on an Android phone and an iPhone waits for phones (8.6) | `tests/unit/care/rules.test.ts` "read back however they are typed or scanned, and nothing else (T7)"; `tests/e2e/care/qr.spec.ts` "Scan their code (Doctor.dc.html:186-190; D11, DB29, T7)"; `tests/unit/care-hygiene.test.ts` "puts no number, PIN or code in a URL: everything goes in a JSON body (T7)" |
| T8 | Cross-site request forgery | Tested | `tests/unit/care/router.test.ts` "refuses writes from anywhere but the site (T8)"; `tests/unit/care/access-matrix.test.ts` "refuses the new writes from another site or with no Origin (T8)"; `tests/api/auth.test.ts` "refuses a write from another origin, or with none (T8)"; `tests/api/care.test.ts` "refuses a write from another origin, or with none (T8)" |
| T9 | Script injection through notes, questions and answers | Tested | `tests/unit/care-hygiene.test.ts` "never turns a string into HTML (T9)"; `tests/unit/care/care-routes.test.ts` "keeps notes as typed, markup included (T9)"; `tests/e2e/care/patients.spec.ts` "a record's text shows as typed, markup included (T9)" |
| T10 | Health data in logs, URLs or analytics | Tested | `tests/unit/care/hygiene.test.ts` "writes to the log only through log.ts (T10)"; `tests/unit/care/router.test.ts` "answers 500 for anything unexpected, and logs one line with no detail (T10)"; `tests/api/run.sh` "T10, once every line is written"; `tests/e2e/care/fixtures.ts` "My care's privacy check, on every care test" |
| T11 | The service worker saving signed-in data | Tested | `tests/unit/care/sw.test.ts` "cover the API and My care in both languages"; `tests/e2e/care/care.spec.ts` "saves no /api answer and no /care page (T11)"; `tests/e2e/care/care.spec.ts` "offline, a care page shows My care's offline page, in its language (6.4, W15)"; `tests/e2e/care/patients.spec.ts` "caches no /api answer and no care page (T11)" |
| T12 | A shared phone and logging out | Tested in part: the app switcher's snapshot waits for phones (8.6) | `tests/e2e/care/care.spec.ts` "after logging out, Back shows no record (T12)"; `tests/e2e/care/care.spec.ts` "a page the browser restores from memory after a log-out elsewhere shows no record (T12"; `tests/e2e/care/care.spec.ts` "nothing is stored on the device but the language (P:840)"; `tests/e2e/care/patients.spec.ts` "after a log-out on another page, Back shows no record (T12)" |
| T13 | Backups | Tested in part: an export imports whole into an empty database. The restore drill was rehearsed on a local database in phase F (D1), and waits for the alpha (RUNBOOK 6; 9.3) | `tests/api/roundtrip.test.ts` "a local D1 export, imported into an empty D1 (8.2, T13)" |
| T14 | Admin and account access | Tested in part: the RUNBOOK's list of who holds access is reviewed at the handover (9.3) | `tests/api/admin.test.ts` "keeps admin routes from everyone else (T14)"; `tests/unit/care/care-routes.test.ts` "who may reach a record (5.2, 8.3, T14)" |
| T15 | The data subject's rights | Tested in part: requests by email wait for the DPO (decision 5) | `tests/unit/care/export.test.ts` "the export (db/export.ts against every table; T15)"; `tests/unit/care/erase.test.ts` "deleting an account (db/erase.ts against every table; T15)"; `tests/api/privacy.test.ts` "GET /me/export and POST /me/delete (5.3, T15; phase E)" |
| T16 | Breach notification | Waits for the alpha and people: the breach drill (RUNBOOK 7), and a named team and DPO (decision 5). It is rehearsed on paper in phase F (D2) | None yet |
| T17 | Under-18s | Tested: the "I am 18 or older" tick is required. That it is self-declared is the risk the plan accepts | `tests/api/auth.test.ts` "checks every field at once, and refuses the easiest PINs, a wrong notice and no adult tick" |
| T18 | Real data in the alpha, and the "Test version" banner | Tested | `tests/unit/care/rules.test.ts` "settings the Worker refuses (T18)"; `tests/unit/care/router.test.ts` "the fetch handler (2.4, T18)"; `tests/api/auth.test.ts` "fails for a number off the allow-list as for a wrong code (T18)"; `tests/e2e/care/care.spec.ts` "every signed-in state has the banner and the emergency line (P:785)" |
| T19 | SMS abuse and cost | Tested in part: Turnstile waits for the owner's OK (N3) | `tests/unit/care/rules.test.ts` "take Philippine mobile numbers only (T19)"; `tests/api/guards.test.ts` "the caps on codes (5.4, T19, data-A2)"; `tests/api/guards.test.ts` "hold the daily cap on all codes, and log it for the owner (T19)" |
| T20 | Finding out who has an account | Tested | `tests/api/auth.test.ts` "gives a wrong PIN and an unknown number the same answer (T20)"; `tests/api/guards.test.ts` "locks a number with no account the same way, with the same answers (T20)"; `tests/unit/care/pin.test.ts` "has a dummy for unknown numbers that is well formed, at the set cost, and never verifies (T20)" |
| T21 | Running out of free requests | None, by design: the plan watches the limit in Cloudflare's metrics, and production runs on Workers Paid (2.3) | None |
| T22 | Dependencies | Tested: the Linux check's audit step audits the site's packages and then the Worker's own in `worker/`, and fails if either has an advisory | `scripts/linux-check.sh` "audit" (`npm audit --omit=dev`, then with `--prefix worker`) |
| T23 | Health workers seeing more than they need | Tested: every view is audited. What a share shows is the patient's choice, told before sharing | `tests/unit/care/worker-view.test.ts` "writes one record_viewed row per record, with the patient, and one per list load without (3.2, DB13)" |
| T24 | Locking someone out on purpose | Tested | `tests/unit/care/rules.test.ts` "the lockout (5.4, T24)"; `tests/api/guards.test.ts` "doubles each later lock, never past an hour, and from the third asks for a code too (T24)"; `tests/api/guards.test.ts` "reports the wrong tries at the next right log-in, then clears the record (T24, call d)" |
| T25 | A phone number given to someone else | Waits for people: decision 1 (what a reset on a long-unused account opens) and decision 5 (the inactive period). Deleting unused accounts is tested, on a running Worker too, and production refuses to run the job while the period is a placeholder | `tests/unit/care/retention.test.ts` "deletes a patient's account unused for its period as the system, as their own deletion would; never a worker's or an admin's"; `tests/api/scheduled/local.test.ts` "deleted the patient unused past the period as their own deletion would"; `tests/api/scheduled/production.test.ts` "logs exactly one retention line, for that reason and no other" |
| T26 | Processors, and where the data is kept | None in code: the handover checklist confirms each processing agreement before the first real patient (9.3) | None |
