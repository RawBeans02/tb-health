# My care phase B spike: results

**Status:** two runs on 23 Nov 2026 by JR. Times are from `date`, which prints PST, meaning Philippine Standard Time (UTC+8); the appendix's stamps are UTC. The lead hasn't reviewed this yet.
- **Run 1, 01:23 to 01:28:** hung at sign-up. It ran on `build/18-my-care` at c36cb6b, with the lockfile and `0001_auth.sql` not yet committed (committed afterwards as 9cf28df).
- **Run 2, 02:03:55 to 02:04:06:** complete. It ran at a4acf88, after four fixes to the rig.

The spike's setup and questions are in `spike/care-auth/README.md`. Plan section 10 gives the stop rule.

**Local only, made-up data only.**
- One local Worker and one local D1, through `spike/care-auth/run.sh`, on an Apple M2.
- Node 22.23.4, the cached Wrangler 4.151.3 and workerd 1.20261019.1, and Better Auth 1.7.18 (lockfile from `--before=2026-11-07`).
- No account, no deploy, no SMS.
- Phone numbers: only `+639000000001` to `+639000000005`, plus `+639000000099` as the unlisted one.

## The stop rule (plan 10)

| Item | Result |
|---|---|
| **The free plan's 10 ms of CPU** | **Fails with the library's default hasher. The stop rule applies.** Its scrypt costs about 45 ms of CPU per hash or verify. A sign-up took 60 ms of CPU, a PIN reset 50 ms (one request each) and a log-in 52 ms (averaged over 10). |
| **The lockout in front of the library** | **Works for the first lockout.** 5 wrong PINs, then 429 with `Retry-After: 900`. Unknown numbers lock the same way, with the same replies. |
| **`SameSite=Strict` cookies** | **Works.** `__Secure-tbph.session_token=…; Max-Age=1209600; Path=/; HttpOnly; Secure; SameSite=Strict`. |

**Custom hashers.** A peppered custom hasher, through the library's own `emailAndPassword.password` option, brings a log-in to 5 to 6 ms of CPU per request (averaged over 10). That was measured with the three cheapest: HMAC, scrypt N=1024 and PBKDF2 10,000. Nothing else is shown under 10 ms:
- their sign-ups read 10 ms (HMAC) and 20 ms (scrypt N=1024), one request each at 10 ms resolution;
- a reset with a custom hasher wasn't run;
- the first library use in an isolate reads 20 ms;
- scrypt N=4096, PBKDF2 100,000 and pepper-then-library-scrypt weren't run end to end.

The HMAC log-in suggests a request costs about 5 ms on this Mac before any hashing.

**The options are the plan's own** (plan 10):
- **Workers Paid:** CPU up to 30 seconds by default (plan 2.3, [S6]). Plan 2.3 already recommends it for production. It keeps the alpha on the free plan unless this measurement says PIN hashing doesn't fit, and with the default hasher it doesn't.
- **A custom hasher in the library.** It works end to end for sign-up and log-in; its costs are in the table below.
- **Another library.**

How much each hasher protects a 6-digit PIN if D1 and the pepper both leak isn't measured here. Weighing that against cost, and choosing, is the lead's and the owner's call.

## A new finding: an auth instance kept across requests can hang

**What happened.** Run 1's first real sign-up got no reply for 300 s (`harness.mjs:157` at 043dc84; line 165 now). Two bounded diagnostics through the guard narrowed it down:
- **An instance built by `/_spike/auth-init` hung when a later sign-up used it.** That request makes no D1 query and returns as soon as the context resolves.
  - The sign-up was still silent after 25 s, in run 1 and in diagnostic 2's H1.
  - H2 hung too, on the same instance in the same Worker, so it isn't an independent repeat.
  - The Worker stayed up: `/health` answered 200. Wrangler's debug log has no request line or error for the hung sign-ups, only inspector messages.
- **An instance built inside a sign-up served a later sign-up** (diagnostic 1: 201 in 59 ms).
- **Run 1's D1 shows the code was spent and no `user` row was written.** So the request stopped after `checkCode`, inside the library's sign-up. Where exactly isn't known.
- **The two cases differ in more than one way.** Both ran only on a local `wrangler dev`.

**A likely mechanism, read from the installed code but not confirmed by a run:**
1. When an instance's context resolves, Better Auth starts a schema check (a D1 introspection) without awaiting it (`better-auth/dist/auth/base.mjs:15-18`).
2. It keeps that promise per instance (`@better-auth/core/dist/db/schema-check.mjs:79`).
3. Every `auth.api.*` call awaits the promise first (`better-auth/dist/api/to-auth-endpoints.mjs:41-42`).

`/_spike/auth-init` returned while the check was still running, so later requests waited on a promise that no longer had a live request to finish it. When a sign-up builds the instance, its own `auth.api` call awaits the check inside that request.

**For the held `worker/accounts.ts` (the lead's call):**
- **Building the instance in every request** avoids the hang. It's the only fix tried, and run 2 completed with it (`src/auth.ts` `getAuth`, a4acf88).
- **Untested alternatives the code suggests:**
  - keep one instance, but await the schema check in the request that builds it;
  - or turn the check off with `advanced.database.validateSchema: false` (`schema-check.mjs:8`).
- **Whether a kept instance is safe on Cloudflare** isn't known.
- **Cost:** a request that builds an instance took 2 to 4 ms of CPU (n=10 and n=5) and 2.8 ms wall (median), about the same as a bare `/health` (2.7 ms).
  - The build's own share isn't separated. Since a4acf88, run 2's `cached_instance` row builds a new instance too; the name is left over from before the fix.
  - In run 1, which still cached, a reused instance took 1.99 ms against 2.73 ms wall.
  - A new instance also runs the schema check on its first `auth.api` call: at least two D1 queries per account request.

## Answers, row by row (the README's table)

| Question | Answer | Evidence (run 2) |
|---|---|---|
| PIN hashing CPU against 10 ms, for the default and peppered alternatives | **Default scrypt: about 45 ms per operation, over the limit.** The peppered alternatives are in the next table. | `hashers`; Node's own scrypt cross-check: 53.8 ms per hash |
| Sign-up in one request (code and PIN in, cookie out) | **Yes, through our own endpoint:** 201 and the cookie, in 65 ms of wall time and 60 ms of CPU, with the default hasher. The phone plugin has no one-request sign-up. The spike adds a server-only endpoint (`tbphSignUp`) that calls the library's internal adapter and `setSessionCookie`. The library's router isn't mounted. | `signup_and_cookie.signup` |
| What a failed half-way sign-up leaves | **Nothing, when the spike's own cleanup runs.** An error thrown after the user row, before any account or session row, gives 500. The cleanup deletes the user, and a retry with a new code gives 201. Not tested: a failure after the account or session row, or a request killed part-way (below). | `half_made_signup` |
| The cookie: `SameSite=Strict`, `HttpOnly`, `Secure`, the `__Secure-` name; log-out | **All four.** Log-out expires the three library cookies (`Max-Age=0`), and the old cookie then gets 401. An unsigned token gets 401, and so does the cookie renamed without its prefix. | `signup_and_cookie` |
| The session row: token stored as-is? IP and user agent empty? | **The token is stored as-is**: D1's `session.token` equals the cookie's token. **IP and user agent stay empty.** | `rows_after_signup` |
| The lockout: 5 tries, one reply for known and unknown numbers | **Yes.** Five 401s, then 429 with `Retry-After: 900`, for known and unknown numbers alike, with identical replies. A wrong PIN and an unknown number get identical 401s, though the cost differs once per isolate (below). | `login` |
| PIN reset ends every session | **Yes, on the one cookie checked:** 200 before, 401 after. The old PIN gets 401 and the new one 200. The library's code deletes every session of the user on reset (`utils/password.mjs:34`, `deleteUserSessions`). | `reset` |
| Codes: 3 tries, one use, none for unlisted numbers | **3 tries: yes.** The right code after three wrong ones gets 401; a new code gets 201. **None for unlisted numbers: yes.** The code reply is identical, and sign-up gets 401. **One use: not measured.** | `codes`, `signup_and_cookie.code_reply_listed_vs_unlisted_identical` |
| SQL migrations as committed files; a trigger, a partial index and a date `CHECK` on local D1 | **All work on local D1.** The append-only trigger refuses an UPDATE. The partial unique index refuses a second live mark and allows one after an undo. The date `CHECK` refuses an impossible date. `foreign_keys` is 1. The generated `0001_auth.sql` and the spike's `0002_spike.sql` apply with `wrangler d1 migrations apply --local`. | `sql`; run log |
| Cold start | **The first library use: 17 ms wall and about 20 ms CPU** (one request, 10 ms resolution). After that, a request that builds a new instance costs about 2 to 4 ms of CPU. | `cold_start` |
| Bundle size | **1.88 MB raw, about 340 KB gzipped** as Wrangler bundled it for dev; 852 KB and 232 KB once minified. | `bundle` |
| Which scrypt is bundled | **Almost certainly `node:crypto`'s,** not the pure-JS fallback. Better Auth's `hashPassword` imports `@better-auth/utils/password`, whose `workerd` export condition maps to `password.node.mjs` (`import { scrypt } from "node:crypto"`). 45 ms per hash is close to Node's own 53.8 ms. The bundle itself wasn't checked: the harness's check looks for source paths a built bundle doesn't contain, and Wrangler deletes the file on exit. | package `exports`; `node_cross_check` |

### Hashers, per operation (the Worker's CPU from `ps`, run 2)

| Hasher | n | CPU per hash (ms) | CPU per verify (ms) | Wall per op inside the Worker (ms) |
|---|---:|---:|---:|---:|
| library scrypt (the default) | 8 | 45.4 | 45.4 | 45 |
| pepper + library scrypt | 8 | 45.0 | 45.0 | 45 |
| pepper + scrypt N=4096 | 30 | 5.3 | 5.6 | 5.4 |
| pepper + scrypt N=1024 | 100 | 1.4 | 1.4 | 1.4 |
| pepper + PBKDF2 100,000 | 5 | 8.0 | 7.3 | 7.0 |
| pepper + PBKDF2 10,000 | 30 | 0.4 | 0.8 | 0.7 |
| pepper + PBKDF2 1,000 | 200 | 0.08 | 0.08 | 0.08 |
| pepper + HMAC only | 2000 | 0.005 | 0.002 | 0.004 |

**End to end through the library** (`custom_hashers_end_to_end`; log-in averaged over 10 requests):

| Hasher | Log-in CPU per request | Sign-up CPU (one request, 10 ms resolution) |
|---|---|---|
| pepper + HMAC | 5 ms | 10 ms |
| pepper + scrypt N=1024 | 6 ms | 20 ms (in an 8.85 ms request) |
| pepper + PBKDF2 10,000 | 6 ms | not logged (made in section 7, status only) |

All three store their own format in `account.password`: `hmac`, `scrypt` or `pbkdf2`, as the spike's dispatcher writes them.

### How far to trust the CPU figures

- **The machine.** They're this Mac's (an M2), as `ps` sees workerd. The real figure is Cloudflare's, from the alpha's metrics (plan 8.5).
- **The local D1 is counted.** It runs inside workerd here. On Cloudflare, D1 runs outside the Worker, so its work shouldn't count toward the Worker's CPU (not measured here).
- **Wrangler's proxy is counted too.** The figures sum both of Wrangler's workerd processes. The proxy's workerd gained one `ps` tick (0:00.07 to 0:00.08) across diagnostic 1's six requests. Its share per request wasn't measured, so the figures err high by an unknown amount.
- **Resolution.** `ps` counts in 10 ms steps, and each figure is a difference between readings summed over two processes.
  - Per-operation figures are 3 requests of n operations minus 3 of none, divided by n. They're good to about 1 ms for n of 8 or more, and to 1.5 to 3 ms for PBKDF2 100,000 (n=5). The PBKDF2 10,000 split between hash and verify (0.4 against 0.8 ms) is noise: the time inside the Worker is 0.7 ms for both.
  - Single-request figures are only good to 10 to 20 ms: the default sign-up, the PIN reset, the custom hashers' sign-ups and the first library use.
- **Cross-check.** For every hasher, wall time inside the Worker roughly agrees with CPU, within that quantisation. That's expected for work on the request's own thread.

## What the spike does not answer

- **PIN reset with a custom hasher** (review finding spike-A3). The reset ran only with the default hasher. The library's code shows the reset hashes with `emailAndPassword.password.hash` when it's set (`context/create-context.mjs:183`); a custom-hasher run would confirm it.
- **"One use" of a code** (spike-A6): no request reuses a spent code.
- **The lockout beyond the first lock:** doubling, the 1-hour cap, the code needed after the third lockout (gap a), and wrong tries sent at the same moment (data-A1). The spike's guard is a cut-down copy of `worker/guard.ts`.
- **Races:** every harness request was sent one at a time.
- **The worst-case log-in for an unknown number** (spike-A4). The first one in each isolate hashes twice, building the dummy and then verifying. The average of 4 hides it, and with it the timing difference T20 cares about.
- **"PIN reset ends every session"** was checked on one cookie, with no count of the account's other sessions (spike-A7). The library's code deletes them all.
- **A half-made sign-up in the other cases** (spike-A9): a failure after the account or session row, or a request killed part-way, for example by the CPU limit. A killed request would skip the cleanup and leave the user row, and the number would get `phone_taken` from then on.
- **The library's own rate limiter and Origin check** never ran, because its router isn't mounted (spike-A16).
- **The first request after start (cold start)** is made by `run.sh`'s health poll, not timed by the harness (spike-A8).
- **The spike's sign-up is narrower than plan 5.3's:** no role, consent, adult tick or invitation (spike-A17).
- **Session expiry and the 24-hour cookie refresh** (`updateAge`) were never exercised.

## Facts for the held work and the plan

- **Session tokens are stored as-is** in `session.token`. Plan 3.2 asked whether they're hashed: they aren't.
  - A token read from D1 isn't enough on its own: an unsigned token got 401.
  - With `BETTER_AUTH_SECRET` as well, anyone who can read D1 can use a live session.
  - Accept, mitigate or look elsewhere: the lead's call.
- **Session lifetimes:** the library has one lifetime for every role (14 days idle here) and no absolute cap. T3's per-role limits need our own check.
- **Codes** are kept in the spike's own `codes` table as HMACs. The plugin's code store is bypassed through `verifyOTP`.
- **Empty IP and user agent** depend on passing the library only the Cookie header (`libraryHeaders`), as the held Worker must.
- **The session's timestamps are text in D1:** `session.createdAt` and `expiresAt` read back as `text` (one row checked). 0001 declares them, and the other library tables' timestamps, as `date`. Plan 3.1's INTEGER-millisecond rule holds only for our own tables.
- **The library makes `account` with OAuth columns** that My care never fills: access, refresh and id tokens, and scope. 0001 is the generated file as it stands.
- **Telemetry:** Better Auth's telemetry code is in the bundle (`create-context` imports it) but can't send. With no `BETTER_AUTH_TELEMETRY_ENDPOINT` set, `createTelemetry` returns a no-op, and `src/auth.ts` turns it off as well.
- **Wrangler writes its own logs outside the repository,** under `~/Library/Preferences/.wrangler/logs/`. Bindings appear there as `(hidden)`, and metrics dispatch is off ("Dispatching disabled").

## The runs

**Run 1, 01:23 to 01:28: failed.**
- The migrations applied and the Worker started. Sections 1 to 3 ran; then sign-up hung, and the harness died at undici's 300 s timeout.
- No raw results file was written.
- Its CPU figures were all about 0. `run.sh` had picked Wrangler's proxy workerd. Diagnostic 1 showed it: a 106 ms clock call added 110 ms to the second workerd and nothing to the first. (Run 1's own clock call took 90 ms.)

**Diagnostics, 01:47 and 01:57:** two short guarded runs of a script in JR's scratchpad, with a time limit on every request. Their results are above.

**Fixes, one commit each, all inside `spike/care-auth/`:**
- d0ee10b: CPU from every workerd under Wrangler. The run stops if there's none.
- 7cd82cc: a 30 s limit on each harness request.
- ccafce5: raw results written after every section.
- a4acf88: a new auth instance per request.

**Run 2, 02:03:55 to 02:04:06: complete.**
- Every section ran, and `run.sh` stopped the Worker.
- Afterwards `pgrep` found no workerd or Wrangler. That check is in the guarded job's own output, not `run.sh`'s log.
- The guard's peak was 6.39 GB.

## Appendix: run 2's raw results

`spike/care-auth/results/raw-20261123-020355.json` is git-ignored, so here it is in full. Cookie values are reduced to their lengths, and it holds no phone number.

```json
{
 "started": "2026-11-22T18:03:55.640Z",
 "base": "http://127.0.0.1:8790",
 "workerd_pid": "37724,37725",
 "cold_start": {
  "health_ms": [
   36.38,
   2.74
  ],
  "first_library_use": {
   "statuses": [
    200
   ],
   "wall_ms_median": 16.8,
   "cpu_ms_per_request": 20
  },
  "cached_instance": {
   "statuses": [
    200
   ],
   "wall_ms_median": 3.44,
   "cpu_ms_per_request": 4
  },
  "new_instance_each_request": {
   "statuses": [
    200
   ],
   "wall_ms_median": 2.77,
   "cpu_ms_per_request": 2
  }
 },
 "clock": {
  "outside_wall_ms": 110.45,
  "inside_performance_now_ms": 107,
  "inside_date_now_ms": 107
 },
 "hashers": {
  "library-scrypt hash": {
   "n": 8,
   "cpu_ms_per_op": 45.417,
   "wall_ms_per_op": 45.803,
   "inside_ms_per_op": 45.75,
   "error": null
  },
  "library-scrypt verify": {
   "n": 8,
   "cpu_ms_per_op": 45.417,
   "wall_ms_per_op": 44.513,
   "inside_ms_per_op": 44.5,
   "error": null
  },
  "pepper-library-scrypt hash": {
   "n": 8,
   "cpu_ms_per_op": 45,
   "wall_ms_per_op": 45.216,
   "inside_ms_per_op": 45,
   "error": null
  },
  "pepper-library-scrypt verify": {
   "n": 8,
   "cpu_ms_per_op": 45,
   "wall_ms_per_op": 44.438,
   "inside_ms_per_op": 44.375,
   "error": null
  },
  "pepper-scrypt-1024 hash": {
   "n": 100,
   "cpu_ms_per_op": 1.4,
   "wall_ms_per_op": 1.369,
   "inside_ms_per_op": 1.37,
   "error": null
  },
  "pepper-scrypt-1024 verify": {
   "n": 100,
   "cpu_ms_per_op": 1.433,
   "wall_ms_per_op": 1.373,
   "inside_ms_per_op": 1.37,
   "error": null
  },
  "pepper-scrypt-4096 hash": {
   "n": 30,
   "cpu_ms_per_op": 5.333,
   "wall_ms_per_op": 5.418,
   "inside_ms_per_op": 5.4,
   "error": null
  },
  "pepper-scrypt-4096 verify": {
   "n": 30,
   "cpu_ms_per_op": 5.556,
   "wall_ms_per_op": 5.403,
   "inside_ms_per_op": 5.4,
   "error": null
  },
  "pepper-pbkdf2-1000 hash": {
   "n": 200,
   "cpu_ms_per_op": 0.083,
   "wall_ms_per_op": 0.079,
   "inside_ms_per_op": 0.08,
   "error": null
  },
  "pepper-pbkdf2-1000 verify": {
   "n": 200,
   "cpu_ms_per_op": 0.083,
   "wall_ms_per_op": 0.081,
   "inside_ms_per_op": 0.08,
   "error": null
  },
  "pepper-pbkdf2-10000 hash": {
   "n": 30,
   "cpu_ms_per_op": 0.444,
   "wall_ms_per_op": 0.699,
   "inside_ms_per_op": 0.7,
   "error": null
  },
  "pepper-pbkdf2-10000 verify": {
   "n": 30,
   "cpu_ms_per_op": 0.778,
   "wall_ms_per_op": 0.704,
   "inside_ms_per_op": 0.7,
   "error": null
  },
  "pepper-pbkdf2-100000 hash": {
   "n": 5,
   "cpu_ms_per_op": 8,
   "wall_ms_per_op": 6.97,
   "inside_ms_per_op": 7,
   "error": null
  },
  "pepper-pbkdf2-100000 verify": {
   "n": 5,
   "cpu_ms_per_op": 7.333,
   "wall_ms_per_op": 6.85,
   "inside_ms_per_op": 7,
   "error": null
  },
  "pepper-hmac hash": {
   "n": 2000,
   "cpu_ms_per_op": 0.005,
   "wall_ms_per_op": 0.004,
   "inside_ms_per_op": 0.004,
   "error": null
  },
  "pepper-hmac verify": {
   "n": 2000,
   "cpu_ms_per_op": 0.002,
   "wall_ms_per_op": 0.003,
   "inside_ms_per_op": 0.003,
   "error": null
  }
 },
 "signup_and_cookie": {
  "code_reply_listed_vs_unlisted_identical": true,
  "code_status": 202,
  "common_pin": [
   422,
   "common_pin"
  ],
  "signup": {
   "status": 201,
   "wall_ms": 64.62,
   "cpu_ms": 60,
   "set_cookie": [
    "__Secure-tbph.session_token=<83 characters>; Max-Age=1209600; Path=/; HttpOnly; Secure; SameSite=Strict"
   ],
   "api_headers": {
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
    "strict-transport-security": "max-age=31536000",
    "referrer-policy": "no-referrer",
    "cross-origin-resource-policy": "same-origin"
   }
  },
  "rows_after_signup": {
   "user": true,
   "email_is_placeholder": true,
   "sessions": 1,
   "session_ip_values": [
    ""
   ],
   "session_user_agent_values": [
    ""
   ],
   "token_in_d1_equals_cookie_token": true,
   "accounts": [
    {
     "provider": "credential",
     "password": "library salt:key, 161 characters"
    }
   ],
   "session_storage_types": {
    "created_at": "text",
    "expires_at": "text"
   }
  },
  "me": 200,
  "me_with_unsigned_token": 401,
  "me_with_cookie_renamed_without_prefix": 401,
  "logout": {
   "status": 204,
   "set_cookie": [
    "__Secure-tbph.session_token=<0 characters>; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Strict",
    "__Secure-tbph.session_data=<0 characters>; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Strict",
    "__Secure-tbph.dont_remember=<0 characters>; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Strict"
   ]
  },
  "me_with_old_cookie_after_logout": 401
 },
 "login": {
  "right_pin": {
   "statuses": [
    200
   ],
   "wall_ms_median": 52.4,
   "cpu_ms_per_request": 52,
   "set_cookie": [
    "__Secure-tbph.session_token=<87 characters>; Max-Age=1209600; Path=/; HttpOnly; Secure; SameSite=Strict"
   ]
  },
  "wrong_pin": {
   "statuses": [
    401
   ],
   "wall_ms_median": 51.79,
   "cpu_ms_per_request": 52.5
  },
  "unknown_number": {
   "statuses": [
    401
   ],
   "wall_ms_median": 52.49,
   "cpu_ms_per_request": 60
  },
  "wrong_and_unknown_replies_identical": true,
  "lockout_known": [
   401,
   401,
   401,
   401,
   401,
   429
  ],
  "lockout_unknown": [
   401,
   401,
   401,
   401,
   401,
   429
  ],
  "retry_after": [
   "900",
   "900"
  ],
  "locked_replies_identical": true,
  "api_headers_on_401": {
   "cache-control": "no-store",
   "x-content-type-options": "nosniff",
   "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
   "strict-transport-security": "max-age=31536000",
   "referrer-policy": "no-referrer",
   "cross-origin-resource-policy": "same-origin"
  },
  "api_headers_on_429": {
   "cache-control": "no-store",
   "x-content-type-options": "nosniff",
   "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
   "strict-transport-security": "max-age=31536000",
   "referrer-policy": "no-referrer",
   "cross-origin-resource-policy": "same-origin"
  }
 },
 "reset": {
  "me_before": 200,
  "reset": {
   "statuses": [
    204
   ],
   "wall_ms_median": 54.77,
   "cpu_ms_per_request": 50
  },
  "me_old_cookie_after": 401,
  "login_old_pin": 401,
  "login_new_pin": 200
 },
 "codes": {
  "wrong_code_tries": [
   401,
   401,
   401
  ],
  "right_code_after_three_wrong": 401,
  "right_code_new_request": 201,
  "unlisted_number_signup": 401
 },
 "custom_hashers_end_to_end": {
  "pepper-pbkdf2-10000": {
   "signup": null,
   "login": {
    "statuses": [
     200
    ],
    "wall_ms_median": 6.58,
    "cpu_ms_per_request": 6
   },
   "stored": [
    {
     "provider": "credential",
     "password": "pbkdf2, 79 characters"
    }
   ]
  },
  "pepper-hmac": {
   "signup": {
    "statuses": [
     201
    ],
    "wall_ms_median": 6.19,
    "cpu_ms_per_request": 10
   },
   "login": {
    "statuses": [
     200
    ],
    "wall_ms_median": 5.73,
    "cpu_ms_per_request": 5
   },
   "stored": [
    {
     "provider": "credential",
     "password": "hmac, 71 characters"
    }
   ]
  },
  "pepper-scrypt-1024": {
   "signup": {
    "statuses": [
     201
    ],
    "wall_ms_median": 8.85,
    "cpu_ms_per_request": 20
   },
   "login": {
    "statuses": [
     200
    ],
    "wall_ms_median": 6.92,
    "cpu_ms_per_request": 6
   },
   "stored": [
    {
     "provider": "credential",
     "password": "scrypt, 78 characters"
    }
   ]
  }
 },
 "half_made_signup": {
  "status": 500,
  "rows_after": {
   "user": false,
   "orphan_rows": {
    "accounts": 0,
    "sessions": 0
   }
  },
  "retry_with_new_code": 201
 },
 "requests": {
  "foreign_origin": 403,
  "no_origin": 403,
  "text_plain": 415,
  "unknown_route": 404,
  "api_headers_on_404": {
   "cache-control": "no-store",
   "x-content-type-options": "nosniff",
   "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
   "strict-transport-security": "max-age=31536000",
   "referrer-policy": "no-referrer",
   "cross-origin-resource-policy": "same-origin"
  }
 },
 "sql": {
  "audit_update": "refused: Error: D1_ERROR: audit_log is append-only: SQLITE_CONSTRAINT (extended: SQLITE_CONSTRAINT_TRIGGER)",
  "first_live_mark": "allowed",
  "second_live_mark_same_day": "refused: Error: D1_ERROR: UNIQUE constraint failed: spike_marks.time_id, spike_marks.dose_on: SQLITE_CONSTRAINT (extended: SQLITE_CONSTRAINT_UNIQUE)",
  "live_mark_after_undo": "allowed",
  "impossible_date": "refused: Error: D1_ERROR: CHECK constraint failed: dose_on = date(dose_on): SQLITE_CONSTRAINT (extended: SQLITE_CONSTRAINT_CHECK)",
  "foreign_keys_pragma": {
   "foreign_keys": 1
  }
 },
 "bundle": {
  "file": ".wrangler/tmp/dev-gvAXNA/index.js",
  "bytes": 1883812,
  "gzip_bytes": 340521,
  "password_module": {
   "node_crypto_scrypt": false,
   "noble_pure_js_scrypt": false
  },
  "telemetry_code_bundled": true,
  "minified_bytes": 852234,
  "minified_gzip_bytes": 231732
 },
 "node_cross_check": {
  "library_scrypt_hash": {
   "n": 5,
   "cpu_ms_per_op": 53.79,
   "wall_ms_per_op": 53.88
  },
  "verifies": true
 },
 "finished": "2026-11-22T18:04:06.756Z"
}
```
