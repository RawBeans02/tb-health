# My care phase B spike: Better Auth on a local Worker and D1

## Status: paused (21 Nov 2026, 20:28 by `date`)

The owner moved the builders to another project. TB's production and this work are paused until the owner says otherwise. This note holds everything a review needs, so it can start from the branch alone.

- **Written, not yet run:**
  - this spike: nothing is installed, and `migrations/0001_auth.sql` isn't generated yet;
  - on `build/18-my-care`, alongside it:
    - `migrations/0002` to `0005`;
    - `worker/`, the API's core without the account library;
    - `tests/unit/care/`;
    - the care-only changes to the service worker, `_headers`, the release gate and the link check.

  `git log 9e48e7c..build/18-my-care` lists every commit. Phase C is left for later: only its migrations, 0004 and 0005, are written.
- **Not run at all:** no install, build, type check, test or local Worker.
  - Already checked: the public `_headers` text is byte-identical to 9e48e7c's.
  - Still owed: the comparison of the whole public `dist/` with 9e48e7c's.
- **Held until the spike has run:**
  - `0001_auth.sql`;
  - the `/auth/*` routes;
  - the implementation of `worker/accounts.ts`, and `worker/index.ts`;
  - where codes are kept;
  - PIN hashing and session lifetimes.
- **First command,** once the TB lead says TB may run jobs on this Mac again. Then carry on with "Running it" below, heavy steps through the guard:
  ```
  cd spike/care-auth && . ~/.nvm/nvm.sh && nvm use 22.23.4 && npm install --package-lock-only --ignore-scripts --before=2026-11-07
  ```
  Report the spike's result to the lead and stop.
- **Owed after line 9,** through the guard, one at a time, after the lead has reviewed the spike:
  - **The public `dist/` comparison.** Build 9e48e7c and this branch the same way: `npm run build:sample`, the same `SITE_URL`, `TBPH_PRODUCTION` and `TBPH_CHECK`, and `TBPH_CARE` unset. Then compare `dist/` file by file; they must be identical. SR saved a copy of 9e48e7c's sample build in its session scratchpad, which may be gone by then.
  - `npm test`. It now also runs the 5 care test files in `tests/unit/care/`, which have never run, and the edited `tests/unit/launch-check.test.ts`.
  - `npm run check`. It now also type-checks `src/sw-care.ts` and `src/sw-care-first.ts`.
  - `npx tsc -p worker/tsconfig.json`.

  One more tie to the public build: `scripts/check-links.mjs` now fails every build without `TBPH_CARE=true` that ships "My care", "Aking gamutan" or "/api/" in any page or file. That includes an outside link containing `/api/`.
- **Unverified:**
  - whether the `! Permissions-Policy` line, followed by setting the header again, works on a Worker. post-deploy-check must read the deployed value;
  - whether `scripts/serve-dist.mjs` and post-deploy-check's header parser accept a `! Name` line (care builds only);
  - whether the real `D1Database` type fits the narrow `Db` type in `worker/db/d1.ts`.
- **Gaps and SR's own choices, for the lead's call:**
  - **a.** 5.3's log-in takes no code, but 5.4 and T24 need one after the third lockout. `worker/guard.ts` reports `needsCode`, so the log-in route, held for the spike, will need a `code` field.
  - **b.** There's no column for T24's "wrong tries since you last logged in" count, or for 5.3's suspend note. Suspend takes no note for now.
  - **c.** The plan gives no figure for the daily cap on all codes, so 200 is a placeholder (`SENDS.daily` in `worker/guard.ts`). Its count query has no index on `sent_at` alone.
  - **d.** Nothing reads `login_guards.window_start`, and a right PIN deletes the guard row.
  - **e.** 5.4's limit of 20 code requests per IP address an hour isn't built. The guards keep no IP address, so it stays an outer layer.
  - **f.** Decision 3's row in plan 11.1 puts the stage `CHECK` in 0003, but plan 3.2 has it in 0004.
  - **g.** SR's own choices:
    - the code alphabet: 2 to 9 plus 22 letters, leaving out I, L, O and U. It gives the plan's 6.6 × 10^11 and fits its `TBPH-K7QM-3XRA` example;
    - the list of common PINs (`worker/pin.ts`);
    - `WORKER_NEW` also covers suspended workers, so they can see their status;
    - `facility_id` is checked by format only;
    - a verification note can't contain 5 digits in a row.
  - **h.** The offline page for My care (plan 6.4) has no wording in the design files or the content pack, so it's an open slot.

MY-CARE-PLAN section 10 starts phase B with this spike. Its stop rule: if Better Auth can't meet the free plan's CPU limit, the lockout, or `SameSite=Strict` cookies, the builder stops and brings the options to the lead. The results go in `docs/MY-CARE-SPIKE.md`.

**Local only.** It runs on `wrangler dev` with a local D1 (a SQLite file under `.wrangler/`). There's no account id, no deploy and no `wrangler login`. It sends no SMS: the alpha's test code stands in (T18). All phone numbers are made up in a visibly synthetic pattern (`+63900000000n`), and every secret in `.dev.vars.example` is made up too.

**Not the real Worker.** It's a measurement rig. The real Worker (`worker/`) and migrations (`migrations/`) are written alongside it, except the parts that depend on the library: `0001_auth.sql`, the `/auth` routes, PIN hashing and sessions wait for this spike's result and the lead's review. This folder has its own `package.json`, so the site's `package.json` and lockfile don't change.

## What it answers

| Question | Where |
|---|---|
| PIN hashing CPU against 10 ms, for the library's default hasher and peppered alternatives | `src/pin.ts`; harness sections 3, 5 and 8 |
| Sign-up in one request (code and PIN in, cookie out), and what a failed half-way sign-up leaves | `src/auth.ts` (`tbphSignUp`); sections 4 and 9 |
| The cookie: `SameSite=Strict`, `HttpOnly`, `Secure`, the `__Secure-` name; log-out | section 4 |
| The session row: whether the token is stored as-is, and whether IP and user agent stay empty | section 4 (`/api/v1/_spike/rows`) |
| The lockout in front of the library's sign-in: 5 tries, one reply for known and unknown numbers | `src/guard.ts`, `src/index.ts`; section 5 |
| PIN reset ends every session | section 6 |
| Codes: 3 tries, one use, none for unlisted numbers | section 7 |
| SQL migrations as committed files; a trigger, a partial index and a date `CHECK` on local D1 | `migrations/`, `scripts/gen-auth-sql.mjs`; section 11 |
| Cold start, bundle size, which scrypt is bundled | sections 1 and 12 |

## Running it

Only after the lead says heavy jobs may run. Every step uses Node 22.23.4 (`. ~/.nvm/nvm.sh && nvm use 22.23.4`).

1. Write the lockfile with packages at least two weeks old (T22), review it, then install through the guard, with no install scripts (if a package needs its script, ask the lead first):
   ```
   cd spike/care-auth && npm install --package-lock-only --ignore-scripts --before=2026-11-07
   GUARD_NO_DOCKER=1 ../../_handoff/lowmem-run.sh npm ci --ignore-scripts
   ```
2. Generate the library's tables: `node scripts/gen-auth-sql.mjs`. That writes `migrations/0001_auth.sql`.
3. From the repository root, run everything else in one guarded command:
   ```
   GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh bash spike/care-auth/run.sh
   ```
   It applies the migrations to a fresh local D1, starts the Worker on 127.0.0.1:8790, runs `scripts/harness.mjs` and stops the Worker. Afterwards, check that no `workerd` is left behind.

The CPU figures are workerd's process time on this Mac, and they include the local D1 work. They're an estimate: the real figure is the alpha's, from Cloudflare's metrics (MY-CARE-PLAN 8.5).
