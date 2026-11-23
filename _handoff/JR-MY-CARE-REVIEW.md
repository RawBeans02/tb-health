# JR's read-only review of My care, 22 Nov 2026

Three reviewers and three adversarial verifiers read SR's branch against `docs/MY-CARE-PLAN.md`, read-only, while heavy jobs were on hold. They looked for what `tsc` and the unit tests can't show.

- **Totals:** 59 findings: 55 confirmed, 1 uncertain, 3 refuted. This file lists the 56 that weren't refuted, one line each, with the verifier's severity.
- **Known gaps:** findings that are one of SR's gaps a to h are marked with the letter.
- **Ids:** an id is the area and the reviewer's number, such as `data-A1`.
- **Status:** each line now ends with its status at the end of phase B (23 Nov): fixed (with its commit), covered, left (with a reason), or **for the lead**.

## The Worker's HTTP layer and access control

- **http-A1**, low, bug: `worker/routes/admin.ts:84`. If ending the sessions fails after a suspension, nothing can end them later. The suspension commits first, so a retry stops at 409 'already_suspended' and never reaches accounts.endAll.
  - **Status:** Fixed in b16ec21: a retry ends the sessions, then answers 409.
- **http-A2**, low, test-gap: `tests/unit/care/router.test.ts:42`. No test runs any handler in worker/routes, and nothing ties each real route to its rule. The 5.3 admin rules and the /me and /worker outputs are untested, and the fake D1 can't support such tests as written.
  - **Status:** Fixed in 9d39617 and 3cf625a: the route table is pinned to plan 5.3, and the handlers run in the API suite.
- **http-A3**, low, spec-mismatch: `worker/http.ts:99`. Writes that 5.3 lists with input 'none' still need a JSON body of `{}`. An empty body with Content-Type JSON gets 400 bad_json, and no Content-Type gets 415. The tests hide this because the fake always sends '{}'.
  - **Status:** Decided by the lead (call 4): clients send `{}`. Plan 5.1 says so.
- **http-A4**, low, spec-mismatch: `worker/routes/admin.ts:91`. In production, the allow-list routes answer 404 only to an admin. Anyone else gets 403, 415, 413, 400 or 401 first, so the routes are visibly different from an unknown path.
  - **Status:** Fixed in b16ec21: alpha-only routes answer 404 in production before any other check.
- **http-A5**, low, spec-mismatch: `worker/env.ts:37`. The settings check enforces only the test-code half of T18. Nothing refuses production with allow-list rows, or the alpha with an empty list.
  - **Status:** Left: refusing production with allow-list rows needs a D1 read in the settings check. **For the lead.**
- **http-A6**, low, bug: `worker/access.ts:61`. 'Consent in force' means the latest consent that isn't withdrawn. When the newest consent is withdrawn and an older one isn't, the older one still lets the patient in (checked on SQLite). Under T15 that state shouldn't occur, so this is a question, not a confirmed bug.
  - **Status:** Left: that state shouldn't occur under T15, and withdrawing consent is phase E's.
- **http-A7**, low, spike-risk: `worker/app.ts:23`. accountsFor(env) runs outside any try/catch. If the held account implementation throws while it's being set up, the router never turns it into fail(500), so the reply lacks the 5.1 headers and the one allowed log line.
  - **Status:** Fixed in b16ec21: building the accounts can't throw; the library is built on first use, inside the router's try.
- **http-A8**, low, test-gap: `tests/unit/care/router.test.ts:69`. The tests check the six headers on 404, 415/413/400 and the settings 503 only. They never check them on 200, 401, 403, 422, 500 or the kill switch's 503, though commit 7890ce5 says 'on every answer'.
  - **Status:** Partly covered: the API suite checks the headers on 200, 202 and the errors it meets. Not every status.
- **http-A9**, low, test-gap: `tests/unit/care/router.test.ts:81`. Several origin, body, order and access cases are untested: - origin: a truly absent Origin, an absent Sec-Fetch-Site, and any write other than POST; - body: a missing Content-Type, empty, non-UTF-8 and 16 KB-boundary bodies; - order: the precedence in 5.5 item 2; - access: ADMIN and other roles on record or worker routes.
  - **Status:** Partly covered: the API suite checks a foreign origin, no origin and text/plain. The rest is left.
- **http-A10**, low, test-gap: `tests/unit/care/hygiene.test.ts:28`. The PatientScope guard is a text search for `as PatientScope`, not the type test plan 8.1 asks for. It misses angle-bracket casts, imports under another name, and `any` values.
  - **Status:** Left for phase C, when queries take a PatientScope.
- **http-A11**, low, security: `worker/routes/me.ts:26`. A verified health worker can change their display name with PATCH /me. Nothing requires re-verification and nothing writes an audit row, yet T5 relies on the patient seeing the worker's name before sharing.
  - **Status:** **For the lead:** a verified worker renames themselves with no re-verification and no audit row.
- **http-A12**, low, spike-risk: `worker/db/people.ts:24`. PATCH /me changes profiles.display_name only. The plan also keeps the display name in the library's "user".name, so the two copies will drift apart.
  - **Status:** Fixed in b16ec21: the library's user.name holds the placeholder 'account', so there's one copy.
- **http-A13**, low, spike-risk: `worker/access.ts:79`. The verdict type can only refuse with 401 or 403, and admit returns the first rule's refusal. SHARED (phase D) needs a 404, including for unverified and suspended workers, who the WORKER rule refuses with 403.
  - **Status:** Left for phase D: SHARED's 404.
- **http-A14**, low, spike-risk: `worker/accounts.ts:20`. session() returns no cookies, and the router has no way to forward a Set-Cookie on an ordinary request. If the library refreshes the cookie to keep T3's idle timeouts sliding, that refresh would be lost.
  - **Status:** Fixed in b16ec21 and 9d39617: the router passes the library's refreshed cookie on.
- **http-A15**, low, spike-risk: `worker/router.ts:75`. Path ids must match [A-Za-z0-9_-]{1,64}. The {uid} in admin verify and suspend is the library's user id, and whether those ids fit is unchecked.
  - **Status:** Checked: the library's ids are 32 letters and digits; the admin API tests use them in paths.
- **http-A16**, low, nit: `worker/router.ts:13`. DELETE counts as a write for the origin check but skips the Content-Type requirement: no 415, and any body is ignored. 5.1 says writes need application/json.
  - **Status:** Left: no DELETE route exists in phase B. **For the lead before phase C:** should call 4 apply to DELETE too?
- **http-A17**, low, nit: `worker/http.ts:25`. answer() spreads extra.headers after the six API headers, so a handler or an HttpError can replace one of them, such as Cache-Control.
  - **Status:** Left: no handler sets those headers.

## The Worker's data layer, guards, PIN rules and validation

- **data-A1**, medium, spike-risk: `worker/guard.ts:27`. The PIN lockout is check-then-act. standing() only reads, the PIN check runs next, and recordFailure() counts the miss afterwards. Many wrong tries sent at once all see lockedMs 0 and all get their PIN checked before the 5th failure locks the number, so T2's online limit can be passed by sending in parallel.
  - **Status:** Fixed in b16ec21: one counting upsert before the PIN; 20 tries at once give 5 checks in the API suite.
- **data-A2**, medium, bug: `worker/guard.ts:71`. The per-number and daily code caps are also check-then-insert. sendAllowed() counts, and sendRecord() is a separate unconditional INSERT added to a later batch, so code requests for one number sent at the same time can all pass the count and go past 3 an hour or 5 a day.
  - **Status:** Fixed in b16ec21: one INSERT … SELECT; checked under simultaneous requests.
- **data-A4**, medium, test-gap: `tests/unit/care/rules.test.ts:89`. None of guard.ts's four D1 functions and no function in db/people.ts runs under npm test, and fakes.ts can't run them in any useful way. The plan's T2, T19, T24 and T5 tests and 8.1's code-expiry test have no counterpart, and nothing checks that each admin change puts its audit row in the same batch.
  - **Status:** Fixed in 9d39617 and 3cf625a: the API suite, and db.test.ts on the real schema.
- **data-A3**, low, spec-mismatch: `migrations/0002_people.sql:71`. T24's log-in code (needed after the third lockout) has no purpose it can be requested or counted under. code_sends.purpose, sendRecord's type, 5.3's POST /auth/code and the spike's checkCode all allow only 'signup' or 'reset'. SQLite can't change a CHECK in place, so adding a purpose once 0002 is applied outside this Mac means rebuilding code_sends.
  - **Status:** Fixed in 0121149: 'login' is in 0002's CHECK (the lead's call 6).
- **data-A5**, low, spec-mismatch: `worker/crypto.ts:41`. readCode strips every \s character, so a code with a tab, newline, CR, VT, FF or U+2028 inside it is accepted, though T7 says control characters in a QR are refused. toUpperCase can also turn non-code input into a code: 'K7QM3Xß' becomes 'K7QM3XSS'.
  - **Status:** Fixed in 45ca7f1: ASCII letters, digits, spaces and dashes only, checked first.
- **data-A6**, low, spec-mismatch: `worker/db/people.ts:115`. T1 needs a worker who resets their PIN to be re-verified by an admin, but verifyWorker only works while verified_at is NULL, and nothing in worker/ ever sets it back to NULL. Re-verification therefore depends on the held reset route clearing verified_at, which would overwrite verified_by and verification_note in place. No comment, test or plan line records this.
  - **Status:** Fixed in b16ec21 and 3cf625a: a reset clears the verification, before the PIN changes.
- **data-A7**, low, spec-mismatch: `worker/guard.ts:81`. sendAllowed returns one boolean for three different refusals, so the held /auth/code route can't tell that the daily cap on all codes was reached. T19 says the owner gets an alert at that point.
  - **Status:** Fixed in b16ec21: claimSend says which cap held; the daily one is logged as 'daily_cap'.
- **data-A9**, low, spec-mismatch (gap g): `worker/validate.ts:13`. The no-numbers rule for the verification note catches 5 ASCII digits in a row only. A phone number in its usual Philippine form ('0917 123 4567', '+63 917-123-4567') or written in full-width digits passes, though the comment says the rule exists to keep phone numbers out (3.3).
  - **Status:** Left: a choice of SR's (gap g).
- **data-A10**, low, nit: `worker/guard.ts:3`. Every guard function takes the phone key as a plain string, so nothing in the types or tests stops a route from passing the phone number itself. That would store raw numbers in login_guards and code_sends, which 3.3 rules out.
  - **Status:** Fixed in 45ca7f1: guard.ts takes a PhoneKey, a type only phoneKey() makes.
- **data-A11**, low, nit: `worker/guard.ts:41`. recordFailure commits its own statements and returns a boolean, so the 'locked' audit row can't be in the same batch as the lock. That breaks audit.ts's stated rule that each audit entry commits together with its change.
  - **Status:** Left: lock and audit are two writes. The audit row is written right after a lock that succeeded, never without one.
- **data-A12**, low, test-gap: `tests/unit/care/hygiene.test.ts:32`. The schema does not stop deletes from audit_log (its trigger covers UPDATE only, as the plan wrote it), so this regex is the only guard, and it misses common spellings.
  - **Status:** Fixed in 45ca7f1: the pattern catches quoted, bracketed and schema-prefixed names.
- **data-A13**, low, nit: `worker/validate.ts:25`. A body with a "__proto__" key is not refused as unknown. Assigning this.errors['__proto__'] = 'unknown' calls the prototype setter instead of adding a key, so done() sees no errors.
  - **Status:** Left: validate.ts is unchanged; the Fields class is phase C's to rework.

## The spike rig

- **spike-A1**, medium, test-gap: `spike/care-auth/scripts/harness.mjs:157`. Every CPU figure taken from one request is rounded to 10 ms, which is exactly the stop rule's limit. That covers sign-up CPU (sections 4 and 8), the PIN reset and the first library use, so a reading of 0, 10 or 20 can't tell a pass from a fail.
  - **Status:** Recorded in docs/MY-CARE-SPIKE.md: single-request figures are good to 10 to 20 ms.
- **spike-A3**, medium, test-gap: `spike/care-auth/scripts/harness.mjs:218`. The PIN reset runs only with library-scrypt, where the configured hasher is the library's own default. So the run can't show whether resetPasswordPhoneNumber uses emailAndPassword.password.hash. The plan's own hasher (pepper then library scrypt) is never run through sign-up, log-in or reset. On top of that, verifyStored accepts an unpeppered library hash, so a reset that skipped the pepper would still log in.
  - **Status:** Covered in the Worker: the API suite resets a PIN with our own hash.
- **spike-A4**, medium, test-gap: `spike/care-auth/src/pin.ts:139`. The first log-in for an unknown number in each isolate does two hashes: the dummy is built lazily, then verified. The harness averages that request with three others, so the worst-case log-in CPU, and the timing difference T20 cares about, are never shown.
  - **Status:** Fixed in the Worker (795b60c): the dummy is built, not hashed.
- **spike-A18**, medium, spike-risk: `tsconfig.json:4`. None of the planned checks type-checks the spike. A wrong Better Auth signature will only show up at runtime, inside the guarded spike run.
  - **Status:** Covered: tsc -p worker/tsconfig.json type-checks the real code against Better Auth's types (it caught one error). The spike isn't checked.
- **spike-SR1**, medium, spike-risk: `spike/care-auth/src/auth.ts:37`. The spike's one-request sign-up depends on these Better Auth 1.7.18 plugin and internal-adapter APIs, unconfirmed because node_modules isn't installed. authOptions also runs in gen-auth-sql (step 2), so a missing `.serverOnly` fails there first.
  - **Status:** Confirmed by the runs (docs/MY-CARE-SPIKE.md) and by tsc on the Worker.
- **spike-SR2**, medium, spike-risk: `spike/care-auth/src/auth.ts:83`. Several measurements depend on what these option names mean in 1.7.18, not on whether they exist. If one is ignored, some results stay plausible. For example, the PIN length and the custom hasher on reset (see A3), or the plugin reset not calling verifyOTP.
  - **Status:** Confirmed by the runs and the API suite.
- **spike-SR3**, medium, spike-risk: `spike/care-auth/src/index.ts:121`. The routes depend on these auth.api call shapes and error statuses. If a status differs, a wrong PIN becomes a 500 rather than the counted 401, and the lockout results break.
  - **Status:** Confirmed by the runs and the API suite.
- **spike-A2**, low, bug: `spike/care-auth/run.sh:74`. If run.sh can't find the workerd pid, every CPU figure becomes null and the run still exits 0 with a results file. The stop rule's main item (CPU) then has no answer, and only `workerd_pid: null` shows it.
  - **Status:** Fixed in d0ee10b: run.sh stops if no workerd is found.
- **spike-A5**, low, test-gap: `spike/care-auth/src/index.ts:149`. A reset the library refuses for any 400 or 403 reason (PIN length, unknown user, a missing prior OTP request) is reported as `invalid_code`, and the harness records only the status. A failure caused by the library would read as a wrong code.
  - **Status:** Left: the spike rig, now done.
- **spike-A6**, low, test-gap: `spike/care-auth/scripts/harness.mjs:226`. The README row 'Codes: 3 tries, one use, none for unlisted numbers' has no measurement for 'one use'. No request reuses a code that already succeeded.
  - **Status:** Covered in the Worker: the API suite checks one use.
- **spike-A7**, low, test-gap: `spike/care-auth/scripts/harness.mjs:219`. 'PIN reset ends every session' is judged from a single cookie. P[0] has at least 10 live sessions at that point, and the harness never counts them after the reset.
  - **Status:** Covered in the Worker: the library's code deletes every session on reset, and the API suite checks two.
- **spike-A8**, low, test-gap: `spike/care-auth/run.sh:61`. The 'Cold start' row doesn't measure the Worker's first request. run.sh's health poll makes it before the harness starts, so harness section 1 times only warm requests and Better Auth's context build.
  - **Status:** Left: the spike rig, now done.
- **spike-A9**, low, test-gap: `spike/care-auth/src/auth.ts:56`. The half-made sign-up check covers only an error thrown inside the try, before any account or session row exists. It can't show what's left when the cleanup doesn't run, and in that case the retry would get phone_taken for good, because the sign-up refuses any existing user row.
  - **Status:** Fixed in the Worker (b16ec21): sign-up replaces a half-made user. The API suite checks it.
- **spike-A11**, low, bug: `spike/care-auth/run.sh:62`. No step has a time limit. A Worker that accepts a connection and never answers keeps the guarded job, and so the machine-wide heavy-job lock it shares with another project, held with no end.
  - **Status:** Partly fixed in 7cd82cc (30 s per request). The Worker's tests/api/run.sh limits every step.
- **spike-A12**, low, bug: `spike/care-auth/scripts/harness.mjs:329`. The raw results file is written only after all 13 sections. Any exception before that loses every result except the terminal output, which run.sh doesn't save.
  - **Status:** Fixed in ccafce5.
- **spike-A13**, low, bug: `spike/care-auth/run.sh:53`. stop() kills only Wrangler and the processes still under it when the script exits. If Wrangler has already died, its workerd is no longer its child, so it's left running on port 8790 and the next run fails the port check.
  - **Status:** Fixed in the Worker's tests/api/run.sh: it records every workerd and stops them. The spike rig is left.
- **spike-A14**, low, spec-mismatch (gap a): `spike/care-auth/src/guard.ts:19`. The spike's lockout is a cut-down copy of worker/guard.ts: it has no needsCode, and its lock update isn't conditional. So the spike measures only the first lockout, not the plan's third-lockout code step or the 1-hour cap.
  - **Status:** Left: the spike rig. The Worker's guard is tested in the API suite and db.test.ts.
- **spike-A16**, low, spec-mismatch: `spike/care-auth/src/auth.ts:82`. The spike turns off the library's rate limiter and IP tracking and never mounts its router, so the library's limits and its Origin check never run. The plan still counts both as an outer layer.
  - **Status:** Accepted: the library's router is never mounted; our limits are in D1.
- **spike-A17**, low, spec-mismatch: `spike/care-auth/src/index.ts:79`. The spike's sign-up is narrower than plan 5.3's: no role, consent, adult or invitation, and no profile, consent or audit rows. Its CPU figure and its half-made-sign-up answer cover only the library's rows.
  - **Status:** Covered in the Worker: the full sign-up is in the API suite.
- **spike-SR4**, low, spike-risk: `spike/care-auth/scripts/gen-auth-sql.mjs:23`. 0001_auth.sql generation depends on these library and Node APIs, all unconfirmed.
  - **Status:** Confirmed: 0001_auth.sql was generated.
- **spike-SR5**, low, spike-risk: `spike/care-auth/src/pin.ts:15`. The hashers and the stored-format dispatch rely on these better-auth/crypto exports and on the library's hash containing no '$'.
  - **Status:** Confirmed by the runs.
- **spike-SR6**, low, spike-risk: `spike/care-auth/scripts/harness.mjs:300`. Some answers depend on guesses about the library's cookie format and Wrangler's bundle. When a guess is wrong, the result reads false without saying why, so 'token hashed in D1' and 'which scrypt' can come out wrong or empty.
  - **Status:** Recorded in docs/MY-CARE-SPIKE.md: the bundle check missed, and the scrypt is settled from the exports.
- **spike-SEC1**, low, security: `spike/care-auth/run.sh:6`. run.sh's comment says no Cloudflare credential is read and nothing goes out. The script only unsets credential environment variables and turns off Wrangler's metrics and error reports. The Worker runs in a local workerd that can make outbound requests, so library telemetry staying off depends only on one option.
  - **Status:** Left: the spike rig, now done.
- **spike-N1**, low, nit: `spike/care-auth/scripts/harness.mjs:32`. The unlisted made-up number doesn't follow the required +63900000000n pattern.
  - **Status:** Left in the spike. The Worker's tests use only +63900000000n.
- **spike-N2**, low, nit: `spike/care-auth/.dev.vars.example:7`. The comment says run.sh sets PIN_HASH per measurement, but run.sh never touches PIN_HASH. The hasher is chosen per request by the harness's x-spike-pin-hash header.
  - **Status:** Left: the spike rig, now done.
- **spike-N3**, low, spike-risk: `spike/care-auth/src/index.ts:14`. The Worker's main module exports a plain function (commonPin) next to the default handler. Whether workerd 1.20261019.1 accepts a named export that isn't a handler is unverified, and a refusal would cost a guarded run (run.sh exits 4). **Uncertain.**
  - **Status:** Settled: workerd accepted the export (the spike ran).
- **spike-N4**, low, nit: `spike/care-auth/run.sh:38`. If the migration step fails, run.sh exits under set -e without saying where to look. The error is only in the log file.
  - **Status:** Fixed in the Worker's tests/api/run.sh: it says where to look.
