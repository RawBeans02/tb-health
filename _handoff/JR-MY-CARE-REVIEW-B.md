# JR's read-only review of phase B's accounts code, 23 Nov 2026

Three reviewers and three adversarial verifiers read the phase B accounts work (3c8b4fd..3460699), read-only. Their areas were the auth flows and the library; guards, codes and SQL under concurrency; and the tests and docs.

- **Totals:** 38 findings: 37 confirmed, 1 uncertain.
- **Severity:** the verifier's.
- **Status:** each line ends with its status: fixed (with its commit), covered, left (with a reason), or **for the lead**.

## Auth flows and the library

- **auth-1**, medium, security: `worker/routes/auth.ts:209`. POST /auth/reset-pin can reveal whether a number has an account through timing (T20). The reply body is the same, but the work behind it is not, and nothing counts or audits the probes. In production listed() is true without a query, so the route is open for every number, even though code sending answers 503.
  - **Status:** Fixed in 3cf625a: the code is checked first, the same work for every number.
- **auth-2**, low, security: `scripts/care-seed-admin.mjs:59`. Seeding a number that already belongs to a patient or health worker silently makes that account an admin. It ends the account's sessions, deletes its PIN, and keeps its consent (and, from phase C, its record) under an admin profile.
  - **Status:** Fixed in 3cf625a: the seed refuses a patient's or worker's number, and the whole file fails.
- **auth-3**, low, spec-mismatch: `worker/router.ts:132`. Log-out and log-out-everywhere don't expire the cookie when a session refresh is due. The router refreshes the session before the handler and appends the refreshed Set-Cookie after the handler's Max-Age=0 one, so the browser keeps the token. Plan 5.3 says log-out 'expires the cookie' (T12).
  - **Status:** Fixed in 3cf625a: routes that end a session skip the refresh; an API test ages the session first.
- **auth-4**, low, security: `worker/routes/auth.ts:238`. From the third lockout on, log-out-everywhere still checks PINs with no code. Anyone holding a session (a stolen cookie, or the shared phone of T12) can go on guessing the PIN, 5 tries per lock, without the SMS that 5.4 and T24 require of a log-in.
  - **Status:** Fixed in 3cf625a: from the third lockout, log out everywhere answers `code_needed`, and the owner logs in with a code first. **JR's default; the lead to confirm.**
- **auth-5**, low, security: `worker/accounts.ts:187`. Log-in does different work for a known number than for an unknown one, despite the comments 'the same work as a wrong PIN' (accounts.ts:186, auth.ts:168). A known number makes 3 more sequential D1 queries. A seeded admin with no PIN skips the hash entirely, so it costs one scrypt less than an unknown number (T20).
  - **Status:** Partly fixed in 3cf625a: an unknown number's log-in makes the library's two look-ups too. Left: a seeded admin with no PIN skips the hash, for the few minutes before its PIN is set.
- **auth-6**, low, bug: `worker/db/people.ts:96`. reopenInvitation never reopens anything. Its WHERE requires used_by IS NULL, but it runs while used_by still holds the new user's id. A worker sign-up that fails in addPerson therefore uses up the invitation for good.
  - **Status:** Fixed in 3cf625a.
- **auth-7**, low, bug: `worker/routes/auth.ts:211`. A PIN reset un-verifies a health worker and writes the pin_reset audit row only after the PIN has changed, in a separate D1 call. If the request dies in between, the new PIN works, the worker stays verified and the reset isn't audited, against T1's 'a reset worker needs re-verification' and 'audited'.
  - **Status:** Fixed in 3cf625a: the verification is cleared before the PIN changes.
- **auth-8**, low, bug: `worker/accounts.ts:156`. Library errors that should be 401 or 409 come back as 500 with an error log line. A refresh that races a log-out of the same session answers 500, and two sign-ups for one number at the same moment answer 500 instead of 409.
  - **Status:** Fixed in 3cf625a: a sign-up race gets 409, and a refresh racing a log-out is harmless.
- **auth-9**, low, bug: `worker/accounts.ts:225`. Log-out can answer 204 while the session is still alive on the server: the library's signOut swallows a failure to delete the session row, and the library logger is off, so nothing records it.
  - **Status:** **For the lead:** the library's sign-out swallows a failed delete, so a 204 can leave the session alive.
- **auth-10**, low, weak-test: `tests/api/admin.test.ts:45`. The test for T5's 'an invitation used for another number fails' passes without testing the phone binding. The invitation it reuses was already spent by number 3, so openInvitation's phone check could be removed and the test would still pass.
  - **Status:** Fixed in 3cf625a: an open invitation is tried with another number, and stays open.

## Guards, codes and SQL

- **codes-1**, medium, race: `worker/codes.ts:86`. checkCode compares a guess first (the DELETE at codes.ts:86-90) and only counts it afterwards, in a separate batch (codes.ts:93-96). Concurrent guesses can therefore all be compared while attempts is still 0, so the 3-try limit (T1) doesn't hold under concurrency. This is the same check-then-count race the lead had fixed for PINs (data-A1), now in the codes. The sign-up path (auth.ts:105) and the PIN reset path (auth.ts:210 -> accounts.ts:121 verifyOTP) have no other per-number limit, because beginAttempt only guards log-in. That makes a reset code, and so the account, open to N concurrent guesses instead of 3.
  - **Status:** Fixed in 3cf625a: each try is counted before it is compared, in one UPDATE … RETURNING.
- **people-1**, low, bug: `worker/db/people.ts:96`. reopenInvitation can never reopen an invitation. Its WHERE requires `used_by IS NULL`, but useInvitation has just set used_by to the new user. The route calls reopen before removing that user. So a health worker's sign-up that fails in addPerson leaves the invitation spent, and an admin has to issue a new one, against the function's own doc comment.
  - **Status:** Fixed in 3cf625a (the same as auth-6).
- **guard-1**, low, race: `worker/guard.ts:92`. "At most 5 PIN checks per lock run" fails when the owner's right PIN races an attacker's run. (a) succeed() deletes the whole row, which also erases wrong tries other requests counted after this try. If the 5th wrong try's lock() runs after that delete, it finds no row and nothing locks, so up to 4+5 = 9 wrong PINs are checked before a lock. The racing wrong tries also disappear from T24's notice. (b) uncount() lowers whatever row is there at the time. If the owner's log-in clears the row and a new run starts between log-out-everywhere's beginAttempt and its uncount, it uncounts a wrong try from the new run, which then gets 6 checks.
  - **Status:** **For the lead:** a right PIN racing an attacker clears tries counted at the same moment. Fix with a conditional clear, or accept?
- **t24-1**, low, spec-mismatch: `worker/codes.ts:47`. After the third lockout, anyone who knows the number can keep the owner from logging in for up to a day, against 5.4/T24's "The real owner is never locked out for longer than an hour". The per-number caps cover all purposes and /auth/code is public, so a stranger can use up the number's 5 codes a day. Each new send also replaces the owner's live code, and 3 wrong codes sent to /auth/login delete it. sendCode also issues 'login' codes at any time, while 5.3 says `login` codes are for after the third lockout.
  - **Status:** **For the lead:** after the third lockout, a stranger can use up a number's codes for a day. A cap of their own for log-in codes?
- **reset-1**, low, bug: `worker/routes/auth.ts:211`. A PIN reset un-verifies a health worker only after the library has written the new PIN and ended the sessions, and does it as a separate D1 call. If afterPinReset fails (a D1 error, or the request killed), the worker keeps the new PIN and stays verified, so T1's 'needs an admin's re-verification before their shares answer again' is skipped. The order fails open.
  - **Status:** Fixed in 3cf625a (the same as auth-7).
- **test-1**, low, weak-test: `tests/api/guards.test.ts:107`. The data-A1 and data-A2 concurrency tests pass just as well if the Worker handles the requests one after another, so they don't show the races are fixed. The code from before the fix would also pass unless interleaving actually happened, and nothing checks that it did.
  - **Status:** Left: the tests can't prove the requests overlapped. They pass if the Worker serialises them. db.test.ts checks each step's logic.
- **test-2**, low, weak-test: `tests/api/admin.test.ts:45`. 'is used once: the same code fails for another number' reuses the invitation P3 already spent. The 422 therefore comes from used_at, whether or not the invitation's phone number is checked. T5's test 'an invitation used for another number fails' is never run against an open invitation.
  - **Status:** Fixed in 3cf625a (the same as auth-10).
- **t24-2**, low, spec-mismatch: `worker/routes/auth.ts:238`. Log out everywhere never checks T24's code requirement, and it refuses while the number is locked. After the third lockout, someone holding a session gets 5 PIN checks per lock without an SMS code, while log-in needs a code for each try (5.4: 'a guesser can't go on without the SMS'). Anyone who knows the number can also block the owner's log-out-everywhere for up to an hour per lock.
  - **Status:** Fixed in 3cf625a (the same as auth-4).
- **plan-1**, low, doc-mismatch: `docs/MY-CARE-PLAN.md:537`. Plan 3.4 says sign-in guards are 'deleted when expired, by a daily cron job'. A guard row can't be dropped when its lock expires: lockouts (escalation, and T24's code from the third lockout on) and wrong_since_login (T24's notice) must outlive locked_until. Written as it stands, the future cron would reset T24.
  - **Status:** Plan 3.4 corrected in 3cf625a: guards outlive their locks. **For the lead:** their retention period (decision 5).

## Tests and docs

- **F3**, medium, weak-test: `tests/api/admin.test.ts:1`. The lead's data-A4 call (test db/people.ts against a local D1) is only partly met. Three functions in db/people.ts are never run against D1: updateProfile (PATCH /me), allowlistRemove (POST /admin/allowlist/remove) and reopenInvitation.
  - **Status:** Fixed in 3cf625a: db.test.ts runs every people, guard and code function on the real schema.
- **F1**, low, doc-mismatch: `docs/RUNBOOK.md:142`. The runbook says that a new or lost PIN_PEPPER means "everyone resets by code". The code refuses a reset by code to an admin that has a PIN, so after a pepper rotation the admin is locked out and the runbook doesn't say how to get back in.
  - **Status:** Fixed in 3cf625a: the runbook says to re-seed the admin after a pepper change.
- **F2**, low, weak-test: `tests/api/run.sh:103`. The T10 log scan covers less than plan T10 asks for. It looks only for the 10 made-up numbers written with '+', the three PINs and the test code. It doesn't look for invitation or share codes, other fixture values, or numbers written another way.
  - **Status:** Partly fixed in 3cf625a: the scan adds TBPH codes and numbers written without '+'. Other fixture values are left.
- **F4**, low, weak-test: `tests/api/auth.test.ts:74`. The cookie test's check for the Secure attribute can never fail. The cookie is picked because it starts with '__Secure-', so it always contains the text 'Secure'.
  - **Status:** Fixed in 3cf625a: the attributes are compared as parts.
- **F5**, low, doc-mismatch: `docs/MY-CARE-PLAN.md:1290`. Open point 30 names the wrong file for the 200-a-day placeholder. SENDS is in worker/codes.ts, not worker/guard.ts.
  - **Status:** Fixed in 3cf625a.
- **F6**, low, doc-mismatch: `docs/RUNBOOK.md:108`. Recovering a lost admin PIN by re-seeding opens a takeover window the runbook doesn't address. By then the testers know the shared test code, and the admin's number is in the made-up pattern and on the allow-list.
  - **Status:** Covered in 3cf625a: the runbook says to set the PIN at once, because anyone with the test code could. Left: rotating the test code first, for the lead to weigh.
- **F7**, low, bug: `scripts/care-seed-admin.mjs:59`. The seed turns any existing account on the given number into an admin. It ends that account's sessions and deletes its PIN without checking that it was already an admin, while the runbook presents it as making or re-making the admin only.
  - **Status:** Fixed in 3cf625a (the same as auth-2).
- **F8**, low, weak-test: `tests/api/guards.test.ts:157`. The code-expiry test would pass even if no code had been made. It never checks that the UPDATE changed a row, or that the same code would have worked before it expired.
  - **Status:** Fixed in 3cf625a.
- **F9**, low, weak-test: `tests/api/auth.test.ts:61`. 'Spends a code after 3 wrong tries' would also pass if a code were spent after 1 wrong try. Nothing shows the right code still works after 2 wrong tries.
  - **Status:** Fixed in 3cf625a: the right code is accepted after 2 wrong tries.
- **F10**, low, weak-test: `tests/api/admin.test.ts:42`. The test titled 'is used once' only shows that an invitation is bound to its number. The second try uses a different number, and the code refuses it on the number alone.
  - **Status:** Fixed in 3cf625a (the same as auth-10).
- **F11**, low, weak-test: `tests/api/admin.test.ts:8`. The test files share number 6, although smoke.test.ts says each file uses its own numbers and runs in no set order. guards.test.ts also counts 'locked' audit rows across the whole database.
  - **Status:** Left: admin.test and guards.test both need number 6 without an account, so they don't clash. Only guards.test locks an unknown number.
- **F12**, low, weak-test: `tests/unit/care/hygiene.test.ts:37`. The hygiene rules miss several realistic ways to load the library, so a forbidden import could slip past them. Nothing slips today.
  - **Status:** Left: the hygiene rules catch every form in use. A deliberate workaround could still pass them.
- **F13**, low, spec-mismatch: `tests/api/auth.test.ts:27`. Two made-up numbers in the new tests are outside the agreed +63900000000n pattern.
  - **Status:** Fixed in 3cf625a: '+10000000000' (not a number at all) and a reference of '00000'.
- **F14**, low, doc-mismatch: `docs/MY-CARE-PLAN.md:195`. Plan 3.2 contradicts what phase B settled and built. It still calls session token hashing unverified, and its comment says user.name holds the display name.
  - **Status:** Fixed in 3cf625a.
- **F15**, low, doc-mismatch: `docs/RUNBOOK.md:107`. RUNBOOK 3.10 and the seed script send the owner to an 'account page's reset' at /care/account that doesn't exist and isn't designed. The API path the runbook gives as the alternative omits the headers every write needs.
  - **Status:** Fixed in 3cf625a: the reset call's headers are given, and the account page is named as not built yet.
- **F16**, low, doc-mismatch: `docs/RUNBOOK.md:143`. The runbook's CODE_HMAC_KEY rows understate what a rotation does. Since phase B the key also keys every lockout, T24 count, code cap and live SMS code, and rotating it silently clears them all.
  - **Status:** Fixed in 3cf625a.
- **F17**, low, spec-mismatch: `worker/sessions.ts:30`. T3's per-role limits are in sessions.ts and router.ts, not in accounts.ts as the lead's call 3 said. The reason is sound (it keeps the library out of the root npm test), but the change hasn't been put to the lead as a change to the call.
  - **Status:** **For the lead:** T3's limits are in `sessions.ts` and the router, not `accounts.ts` as call 3 said, so the root tests never load the library.
- **F18**, low, weak-test: `tests/api/guards.test.ts:84`. The Retry-After checks fail if more than about 1 second passes between the 5th wrong try and the next request, which is possible on the shared machine at nice 10.
  - **Status:** Fixed in 3cf625a: the Retry-After bounds allow about 20 s.
- **F19**, low, bug: `tests/api/run.sh:49`. Before the EXIT trap is set, a timed-out Wrangler step is killed on its own. Any processes it started are not stopped, and the next run then refuses to start because its ports are in use. **Uncertain.**
  - **Status:** Fixed in 3cf625a: run.sh stops everything it started on any exit, from the start.
