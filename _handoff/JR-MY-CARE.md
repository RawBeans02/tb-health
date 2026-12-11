# JR: the My care handover (22 Nov 2026)

> **Update, 30 Nov 2026, 23:09 by `date`: the alpha is live, and the review's fixes go on.** The alpha has run My care since 29 November, and 5d30ac7 since 30 November. The fixes for the pre-alpha review of ca11f82 come in batches on this branch, each pushed after the owner's yes. The latest adds TB-R18 (a signed-in page clears itself once its idle limit has passed), TB-R10 (the `__Host-` session cookie) and TB-R14 (the alpha's admin erase). Its deploy logs everyone out once, and RUNBOOK 4, step 5 then ends every session. The review's open findings, and the plan for them, stay outside the repository. The Jr. Builder has no My care task now; the lead builds what's next.
>
> **Update, 25 Nov, 00:47 by `date`: the alpha is prepared.** `scripts/care-config.mjs`, `scripts/care-admin.mjs` and RUNBOOK 3 and 4 are corrected and rehearsed locally (section 2 of the phase F plan). The Cloudflare steps are the owner's.
>
> **Update, 24 Nov, 23:15 by `date`: phase F's local part is done** (G1 to G8, D1 and D2), on `build/18-my-care-e`. "Phase F, part 2 (the lead and JR)" at the end of this file lists the commits; `_handoff/MY-CARE-PHASE-F-PLAN.md` has each one's proof. What's left waits for the alpha, real phones and people.
>
> **Update, 24 Nov, 04:25 by `date`: phase F has begun** on `build/18-my-care-e`, with the sheets' Escape fix and a unit check E6 broke. "Phase F, part 1 (the lead)" at the end of this file is where to start, and `_handoff/MY-CARE-PHASE-F-PLAN.md` lists what runs locally before the Cloudflare setup.
>
> **Update, 24 Nov, 01:15 by `date`: phase E is built** on `build/18-my-care-e`; "State at the end of phase E (the lead)" at the end of this file is where to start.
>
> **Update, 23 Nov, 23:27 by `date`: one commit on GitHub; phase E has begun.**
> - **GitHub:** the owner's one backup push published this branch as a single commit, 21e6f25, on top of 9e48e7c. Its tree is identical to ccc6a80's, phase D's last commit. The per-slice hashes in this file resolve only in the local repository, on `local/18-my-care-full`, which is never pushed.
> - **From here:** `build/18-my-care` and its later merge to main go from 21e6f25's line.
> - **Phase E:** the lead builds it on `build/18-my-care-e`, cut from 21e6f25. Start from `_handoff/MY-CARE-PHASE-E-PLAN.md`. "The lead's calls after phase D" below has the lead's answers to JR's phase D report.

> **Update, 23 Nov, 22:16: phase D is done.** D0 to D13 are committed on this branch, each proven as its slice says; "State at the end of phase D" and "Picking My care up again" at the end of this file are where to start. Phase C ended at 799800c.
> - **Results of the spike:** `docs/MY-CARE-SPIKE.md`. JR's progress, slice by slice, is under "Progress (JR)".
> - **Stale:** SR's "paused, nothing installed" status in `spike/care-auth/README.md` is out of date.

You're TB Health's builder this week, taking over My care (the patient and health worker accounts) from SR, who is away. SR's conversation can't be resumed, so this file and SR's note are the whole handover. `CLAUDE.md` applies in full.

## Where

- **Folder:** `~/Documents/tb-health_work/tb-health-sr`, a worktree of `~/Documents/tb-health`. It moved from `~/Documents/tb-health-sr` on 23 Nov (about 13:11): the owner wants at most two TB folders in `~/Documents`.
  - It keeps SR's name so its `node_modules` can be reused. They came from 9e48e7c's lockfile until D11, which added one dependency, `qr@0.7.2` (vetted; the lockfile change is its two entries). Run `npm ci --ignore-scripts` after taking the branch.
  - You're its only writer.
- **Branch:** `build/18-my-care`, local only. It's 9e48e7c plus SR's commits plus this file.
- **Other folders are off limits:** `~/Documents/tb-health` and everything in `~/Documents/tb-health_work/` (the release branch's `tb-health-launch`, `tb-health-plan`, and every `tb-health-release-*` and `tb-health-test-*` folder), except this folder once it's moved there (the lead, 13:03).
- **Production of 9e48e7c was due on 22 Nov; its release record is 4931beb on main** (docs only). Never rebase this branch: see "The lead's answers on phase C" below for how main comes in (a merge, when My care is ready).

## Read, in this order

1. `docs/MY-CARE-PLAN.md`, sections 3 (data), 5 (accounts and security), 10 (phases) and 11 (decisions).
   - On 21 Nov the owner took the plan's recommended defaults for decisions 1 to 6 and N1 to N12.
   - The lead records that as V36 in `docs/decisions.md`, with the release record.
2. The status section at the top of `spike/care-auth/README.md`. That's SR's pause note: what's written, what has never run, what waits for the spike, what's unverified, and gaps a to h.
3. `git log --reverse 9e48e7c..build/18-my-care`.

`_handoff/JR-RESUME.md` is the release's resume and doesn't cover My care.

## What to do first

Nothing on this branch has ever been installed, built, type-checked or tested (about 4,900 lines in 59 files). Prove it works before adding to it.

**Start no guarded job until the all-clear for the shared machine;** other projects share the heavy-job lock. Then run one job at a time, each through `GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh`:

1. **The checks.** Run `npm test`, `npm run check` and `npx tsc -p worker/tsconfig.json`. Fix what fails, in small commits that say what failed.
   - Since phase B, the Worker's type check needs `worker/`'s own packages first: `( cd worker && npm ci --ignore-scripts )`. The root checks don't.
2. **The public `dist/` comparison** in SR's note.
   - Build 9e48e7c (a detached worktree in your scratchpad) and this branch the same way: `npm run build:sample`, the same `SITE_URL`, `TBPH_PRODUCTION` and `TBPH_CHECK`, and `TBPH_CARE` unset.
   - Compare the two `dist/` folders file by file. They must be identical. If they aren't, stop and report.
3. **The spike.** Run SR's first command, then follow "Running it" in the README. Write its answers in `docs/MY-CARE-SPIKE.md`.
4. **Report to the lead, then stop.**
   - The lead reviews SR's commits, your fixes and the spike.
   - Then it gives the go for the held parts of phase B: `0001_auth.sql`, the `/auth/*` routes, `worker/accounts.ts` and `worker/index.ts`.

## The lead's calls on SR's gaps

- **a.** Yes. The log-in route takes a `code`, required when `guard.ts` reports `needsCode` (5.4, T24).
- **b.** T24's count of wrong tries since the last log-in goes in **0002 itself**, not a new 0006: the plan's 0006 is `0006_sharing.sql`, and nothing has been applied outside this Mac. Plan 3.2's SQL changes to match. (Changed by the lead on 23 Nov, 02:59; at first it was a new 0006.)
  - Suspending takes no note for now. List the note as open in the plan.
- **c.** Keep 200 as the daily total. Mark it in the code as a placeholder and list it as open in the plan. The index on `sent_at`, and a `'login'` purpose in `code_sends`' CHECK, go in **0002 itself**, for the same reason as b. A CHECK can't be changed in place once applied. (Changed by the lead on 23 Nov, 02:59.)
- **d.** Follow 5.4. Where it's silent, a right PIN clears the guard row only after T24's count has been read for the notice. Leave `window_start` in place, and note in the plan that nothing reads it yet.
- **e.** Agreed: keep no IP addresses (the plan, 3.2). The 20-per-IP limit becomes a Cloudflare rate-limiting rule, which waits for the owner with the other Cloudflare items.
- **f.** Keep 3.2's SQL, with the stage CHECK in 0004, and fix decision 3's row in the plan to match.
- **g.** SR's five choices stand.
- **h.** It stays open. Write no wording for the care offline page; it goes on the owner's queue.

## The lead's calls after the spike (23 Nov, 02:59 by `date`)

The go covers the held phase B parts: `0001_auth.sql` (as generated), `/auth/*`, `worker/accounts.ts` and `worker/index.ts`. The limits below still apply. The public `dist/` must stay unchanged, comparing both builds in the same folder. Send one report when phase B's accounts work is done, then stop.

1. **The PIN hasher** is a custom one, as plan T2 designs it.
   - **Shape:** HMAC the PIN with `PIN_PEPPER`, then scrypt, through `emailAndPassword.password`. Write the scrypt cost into each stored hash, and verify with the stored cost.
   - **The alpha:** N=1024 (6 ms per log-in end to end). The settings check refuses production with the alpha's cost, as T18 refuses the test code.
   - **Production:** its cost is set before any real data, with N8 (Workers Paid, the owner's call). On Workers Paid, use the library's default cost.
   - **Not now:** no Workers Paid for the alpha, and no other library. If the alpha's Cloudflare figures (plan 8.5) show requests over 10 ms, it goes to the owner then.
   - **Also:** run the PIN reset with this hasher in the API tests (spike-A3), and record the change in plan 2.3 and T2.
2. **`worker/accounts.ts`** builds one auth instance per request and never keeps one across requests. Try `advanced.database.validateSchema: false` in the API tests, and keep it if they pass.
3. **Session tokens stored as-is: accepted,** as T3 allows.
   - Write into T3's "Open" line: a D1 copy alone gets 401, and if D1 and `BETTER_AUTH_SECRET` both leak, the breach runbook ends every session and rotates the secret.
   - T3's per-role idle and absolute limits go in our own check in `accounts.ts`.
4. **Writes with input "none":** clients send `{}`. The Content-Type rule stays. Add a line to plan 5.1.
5. **Fix the two medium races before the log-in route:**
   - **data-A1:** count the try before the PIN check, in one conditional `UPDATE ... RETURNING`; a right PIN clears it (call d).
   - **data-A2:** the cap check and the insert become one statement (`INSERT ... SELECT ... WHERE` the count is under the cap), then check the changes.
   - **data-A4:** test `guard.ts` and `db/people.ts` against a local D1 (plan 8.2), including wrong tries sent at the same moment.
   - **The low findings:** fix them in files already being changed, and bring the lead only those that need a decision.
6. **T24's count, `'login'` in `code_sends`' CHECK and the `sent_at` index go in 0002** (see b and c), and plan 3.2's SQL changes to match.

**JR's six defaults (04:28) and the lead's answer (04:29): all stand.**
- **Agreed as written:**
  - 1: codes in our own `codes` table in 0002;
  - 3: `PIN_COST`, `alpha` or `library`, refused in production unless it's `library`;
  - 5: the consent notice version `care-draft-1`;
  - 6: "admins 1 hour" means 1 hour idle and 1 hour absolute.
- **2, `worker/` with its own `package.json` and lockfile.** On a fresh clone with only the root `npm ci`, the root's `npm test`, `npm run check` and the release gate must still pass:
  - anything that loads Better Auth runs from `worker/`;
  - the public release lines don't change;
  - `worker/`'s `npm ci` goes in the My care deploy lines and the runbook only.
- **4, the first admin** is seeded without a PIN. Reset-by-code works for an admin only while it has no PIN.
  - Re-running the seed for an admin also ends that admin's sessions.
  - The runbook has the owner set the PIN straight after the seed, because the alpha's numbers follow a known pattern.

## The lead's calls after phase B (23 Nov, 05:36 by `date`)

The lead checked f933c1d. After the fixes below, the go covers phase C, under the same limits: all wording from the design files or the pack, and [REVIEW] items left open. Send one report when phase C is done, or sooner only if a decision blocks.

1. **t24-1:** log-in codes get a cap of their own, 3 an hour per number, outside the number's daily 5. The global daily total still covers them (T19's alert).
2. **guard-1:** accepted. Note it in T2: at most 4 extra checks, and only while an attacker's tries are in flight during the owner's own log-in.
3. **http-A11:** fix as T1 handles a reset. A verified worker who changes their name goes back to unverified, an audit row is written, and an admin verifies them again.
4. **auth-9:** fix. Our log-out deletes the session row itself, and answers 204 only when no row is left for that token. T3's test, where the old cookie gets 401, stays.
5. **plan-1:** a placeholder: a guard row is deleted 30 days after its last wrong try. List it in plan 3.4 under decision 5. The job itself is phase E's.
6. **Open point 31:** leave `PIN_PEPPER` rotation open. When rotation comes, a hash with no pepper version reads as version 1.
7. **F17:** fine. `sessions.ts` and the router meet call 3 and the lead's condition. Note it in the handover.
8. **http-A16:** DELETE follows the rule for every write: `application/json` and a `{}` body.

**JR's three defaults are confirmed:**
- log out everywhere answers `code_needed` from the third lockout;
- `user.name` holds a placeholder;
- a reset spends the code before any account check.

**Facts to settle:**
- Run the API tests once with `PIN_COST=library` on workerd, as one guarded job. It's for correctness only.
- The README's setup must say Node 22.23.4 (the root tests use Node 22's built-in SQLite).
- The runbook must say that `tsc -p worker` needs `worker/`'s `npm ci`.

## The lead's answers on phase C (23 Nov, 06:35 by `date`)

- **D1, the sheet:** a care-only FormSheet with care-only CSS, using `src/lib/sheet.ts` unchanged. It folds into BottomSheet at a public release, on the owner's yes.
- **D2, "Remove":** the plan's end route with `ends_on` = today, never back-dated. Open point 32 in the plan covers the doctor's review of the last day.
- **D3, no stage:** store nothing, add no new copy, and hide the step text and the bar.
- **D4:** yes, a patient may change their own stage, each change labelled with who made it. Question C19 in plan 12 asks the doctor whether a patient's own "Treatment completed" stops the rule.
- **The stopping point:** build the sign-up UI too, with the 18+ tick's text as an owner slot like the log-in errors. Phase C ends with every screen built and only the W strings open. JR writes none of them; the lead takes the list to the owner before the alpha.
- **Rebase: never** (the lead, 12:43, replacing the 06:35 call). The branch stays on 9e48e7c through phases C and D, so the commits the reviews cite keep their hashes, and 9e48e7c stays the `dist/` and gate baseline.
  - main is at 4931beb on GitHub: docs only, touching none of this branch's files. Don't reuse R5, V36 or V37 in `docs/decisions.md`.
  - When My care is ready for main: merge main into `build/18-my-care` (a merge, not a rebase). Then run the full checks and the `dist/` and gate comparison against main's tip, both builds in the same folder.
- **Defaults:**
  - B1, B3, B19 and B26 agreed.
  - B12 agreed, with the standing condition: with `TBPH_CARE` unset, `dist/` stays byte-identical and the gate's verdict stays the same as 9e48e7c's.
  - B9: no audit rows for a patient's own writes stands. RUNBOOK 6 changes instead: retractions are found from the records' own `retracted_at`. Consultations, results and questions all have it.

## The lead's calls after phase D (23 Nov, 22:55 by `date`)

Phase D was accepted at ccc6a80. The lead's check:
- a clean tree;
- 3984 unit tests and `check` rerun in a fresh worktree;
- the lockfile change is the two `qr` entries;
- no decision string after MC8.

`test:care`, the API suite and the public proof stand on JR's report.

1. **No astro upgrade now.** The `npm audit` advisory (GHSA-r3h5-4585-7x3w) is in `@astrojs/node`'s image endpoint, which this static site doesn't have. An upgrade changes the public `dist/`, so it waits for a release step with its own public proof.
2. **W60 and W61 keep their meanwhile lines.** They stay open with W39, W47 and W55 to W58.
3. **Plan point 34** (workers' codes in plain text) stays as phase B built it, for the production review. **Points 35 and 36** (workers' medicine routes; the list's audit row) are the owner's, raised when they block.
4. **The two lines naming the heavy-job lock's path stay.** `CLAUDE.md` on main already gives the path.
5. **JR's slips** in the phase D report are noted. Nothing was harmed.

## Limits

These are V28 as the owner lifted it on 21 Nov, plus `CLAUDE.md`.

- **Made-up data only,** with phone numbers in the spike's pattern. No real patient data, ever.
- **Local only.**
  - A local Worker and a local D1 through the spike's `run.sh`.
  - Nothing deployed: no Cloudflare resource, no `wrangler login`, no SMS or email service, no new third-party service, no push.
- **Wording.**
  - No edits under `design/`.
  - Wording comes only from the design files or the content pack.
  - The stage names stay provisional, and `[REVIEW]` items stay marked.
- **The public site doesn't change.** With `TBPH_CARE` unset, the build must make the same `dist/` as 9e48e7c.

## Reporting

- **Messages.** The TB Health lead messages you first; reply to its `from` address. Take every timestamp from `date`.
- **This file.** Keep it current: what's done, what's next, open questions.

## Progress (JR)

**22 Nov, 23:36 by `date`: on hold.** The all-clear for the shared machine came at 22:58. The lead is checking the live site (line 10) until about 00:35 and allows file work only until it sends "line 10 done". No guarded job has run.

**Done during the hold (light, unguarded):**
- **Parse checks:**
  - all 36 changed `.ts` files parse with the cached esbuild 0.28.2;
  - every changed `.mjs` file passes `node --check`;
  - `run.sh` passes `bash -n`.
- **Migrations:**
  - 0002 to 0005 match plan 3.2's SQL statement for statement, ignoring comments and whitespace;
  - they apply cleanly to an in-memory SQLite 3.50.6 with a stub `user` table, including the partial indexes and the trigger.
- **Cached tools:** Wrangler 4.151.3 with workerd 1.20261019.1, so `run.sh` won't download.
- **The spike under Node 22.23.4:**
  - `nvm.sh` loads under `run.sh`'s `set -euo pipefail`;
  - the `.ts` files `gen-auth-sql.mjs` imports (`src/auth.ts`, `env.ts`, `guard.ts`, `pin.ts`) pass Node's own type stripping. Only Better Auth's API remains for the run to test;
  - `node --check` wrongly fails a `.ts` file whose first statement is a typed `const`, such as `src/http.ts` and `worker/http.ts`. Node's real loader runs such a file fine (tested in the scratchpad).
- **The public build:**
  - an older public `dist/` (21 Nov 06:11) contains none of "My care", "Aking gamutan" or `/api/`;
  - nothing in `src/`, `public/`, `data/` or the bundled libraries does either, outside source comments and Astro's dev toolbar;
  - so the new `check-links` rule shouldn't fail a public build.
- **Setup for step 2:**
  - a detached 9e48e7c worktree is in the session scratchpad, with an APFS clone of this folder's `node_modules`, identical by `diff -rq`;
  - env for both builds: `env -u TBPH_CARE SITE_URL=https://tb-ph.pages.dev TBPH_PRODUCTION=true TBPH_CHECK=false`, the live release's values.
- **A read-only review against the plan:** 3 reviewers and 3 adversarial verifiers, looking for what `tsc` and the unit tests won't show. 59 findings: 55 confirmed (all low or medium), 3 refuted, 1 uncertain. The 56 not refuted are in `_handoff/JR-MY-CARE-REVIEW.md`, one line each. The ones that matter most:
  - **The lockout and the code caps are check-then-act** (`worker/guard.ts:27`, `:71`). Wrong PINs sent at the same moment are all checked before the 5th failure locks the number. Code requests sent at the same moment can all pass the count. Medium (T2, T19).
  - **T24's log-in code** has no `purpose` it can be requested or counted under. `code_sends.purpose` allows only `signup` and `reset`. This goes with gap a, and fits in 0006.
  - **No unit test runs any D1 function** in `worker/guard.ts` or `worker/db/people.ts`, or any route handler, and the fake D1 can't drive them. Nothing ties each real route to its access rule.
  - **A suspend whose session ending fails can't be retried:** the retry gets 409 `already_suspended` before `endAll` (`worker/routes/admin.ts:84`).
  - **Writes whose input is "none" still need a `{}` body.** An empty body gets 400 `bad_json` (`worker/http.ts:99`). The plan doesn't say, so it's a contract question.
  - **The spike's single-request CPU figures** (sign-up, reset) are rounded to 10 ms, the stop rule's limit. Section 3's batched per-operation figures resolve to about 1 ms and carry the CPU answer.
  - **The spike's other measurement gaps:**
    - if `run.sh` finds no workerd pid, every CPU figure is null and the run still exits 0;
    - no step has a time limit, so a hung Worker holds the shared lock (undici's 300 s default per request is the only bound);
    - a workerd orphaned by a dead Wrangler survives `stop()`.
  - **Nothing type-checks the spike.** Its Better Auth 1.7.18 calls (`src/auth.ts`, `src/index.ts`, `src/pin.ts`, `scripts/gen-auth-sql.mjs`) are first tested by the guarded run.

**23 Nov, after "line 10 done" (23:40). Every job ran through the guard on Node 22.23.4. `date` prints PST, meaning Philippine Standard Time (UTC+8).**
- **Step 1, the checks:**
  - **`npm test`:** passed, 34 files and 2,829 tests, including the 5 care files.
  - **`npm run check`:** `astro check` gave 0 errors over 197 files, with 4 hints in files SR didn't touch. The service worker's `tsc`, now with `sw-care*.ts`, passed. Peak 6.47 GB.
  - **`tsc -p worker/tsconfig.json`:** failed once with TS2322 at `tests/unit/care/router.test.ts:82` (the header objects' inferred union). Fixed in c36cb6b by typing the array. The rerun passes, and the file's 14 tests pass under Vitest.
- **Step 2, the public `dist/`:** both builds used `npm run build:sample` with `env -u TBPH_CARE SITE_URL=https://tb-ph.pages.dev TBPH_PRODUCTION=true TBPH_CHECK=false`. Both passed `check-links`, including the new My care rule.
  - **In two folders,** as the handover says, they differ: 195 of 269 files.
    - Every HTML difference is the `astro-island` `uid` alone. Astro 7.4.5 hashes the component's path into it (`render/component.js:238`, via `client:component-path`).
    - `sw.js` differs only in the revisions and cache version that follow.
  - **The control:** this branch built in the same scratch folder as 9e48e7c gives a byte-identical `dist/` (service worker version 6f039b87dc25 on both).
  - **So the branch doesn't change the public build.** Future comparisons must build both sides in the same folder. Reported to the lead at 01:14.

- **Step 3, the spike:**
  - **The lockfile** (`--before=2026-11-07`): Better Auth 1.7.18 resolved, with 22 packages, all from registry.npmjs.org and none with an install script.
  - **`npm ci --ignore-scripts`:** passed through the guard.
  - **Telemetry:** with no `BETTER_AUTH_TELEMETRY_ENDPOINT` set, the library's telemetry is a no-op whatever its switch says (`@better-auth/telemetry` `createTelemetry`).
  - **`gen-auth-sql.mjs`:**
    - wrote `migrations/0001_auth.sql`: user, session, account and verification, plus 3 indexes;
    - its timestamps are declared `date`, not INTEGER (plan 3.1), and still to be checked in the rows;
    - the real 0001 to 0005 apply together cleanly, and `PRAGMA foreign_key_check` is clean.
  - **`run.sh`, 01:23 to 01:28: failed (rc 1).** The migrations applied, the Worker started, and sections 1 to 3 ran. The guard stopped nothing, and no workerd was left behind.
    - **Sign-up hung.** Section 4's first library sign-up (`harness.mjs:157`) got no reply for 300 s, until undici's headers timeout. Wrangler's log is empty at warn level, and no raw results file was written (it's written only at the end).
    - **The CPU figures are invalid.** workerd's `ps` CPU is about 0 ms per operation for every hasher, while library scrypt spends about 45 ms of wall time inside the Worker. `run.sh` most likely timed Wrangler's proxy workerd, not the Worker's (unverified).
    - **Wall time inside the Worker per operation, on this Mac:**
      - library scrypt (Better Auth's default): about 45 ms for hash and verify;
      - peppered scrypt N=1024: 1.4 ms; N=4096: 5.4 ms;
      - PBKDF2 1,000 rounds: 0.08 ms; 10,000: 0.7 ms; 100,000: 7.0 ms;
      - HMAC: 0.004 ms.
  - **Two bounded diagnostics** (01:47 and 01:57, through the guard, with time limits on every request) pinned both failures:
    - **CPU:** Wrangler runs two workerd processes, its proxy and the Worker's own, and `run.sh` took the proxy.
    - **The hang:** a library instance built by `/_spike/auth-init`, which makes no D1 query, hung silently when a later sign-up used it. An instance built inside a sign-up worked. The likely mechanism is an unawaited schema check, read from the code and not confirmed by a run (`docs/MY-CARE-SPIKE.md`).
  - **Fixes, one commit each, all in `spike/care-auth/`:**
    - d0ee10b: CPU from every workerd;
    - 7cd82cc: a 30 s limit on each request;
    - ccafce5: results saved after every section;
    - a4acf88: a new auth instance per request.
  - **Run 2, 02:03 to 02:04: complete.** The full results are in `docs/MY-CARE-SPIKE.md`, with the raw JSON in its appendix.
    - **CPU: the stop rule applies.** The default scrypt costs about 45 ms of CPU per hash, and sign-up, log-in and reset each cost 50 to 60 ms of CPU per request. A peppered custom hasher through the library's own option works end to end, at 5 to 6 ms per log-in. Its sign-ups read 10 to 20 ms, from one request each, so a sign-up under 10 ms isn't shown.
    - **The lockout** (first lock) and **`SameSite=Strict`** work.
    - **Session tokens** are stored in D1 as-is.

**SR's three "unverified" items are all still unverified.**
- **`! Permissions-Policy` on a Worker:** it needs a deploy, and post-deploy-check reads it.
- **`serve-dist.mjs` and post-deploy-check with a `! Name` line:** not run (care builds only).
- **The real `D1Database` against `worker/db/d1.ts`'s `Db`:** `tsc` passes against the narrow type only, because no Workers types are installed.

**Open for the lead:**
- **The stop rule:** choose Workers Paid, a custom hasher, or another library (plan 10). The spike shows the cost of each hasher; it decides nothing.
- **Session tokens stored as-is in D1.** Accept, mitigate, or look elsewhere?
- **`worker/accounts.ts` (held):**
  - build the auth instance per request, the fix tried; or
  - keep one instance and await the schema check where it's built; or
  - set `validateSchema: false`.
  
  The last two are untested.
- **Writes whose input is "none"** (http-A3): treat an empty body as `{}`, or have clients send `{}`?
- **Future `dist/` comparisons** must build both sides in the same folder.

**Report sent 02:30 by the lead's `date`. The lead's review and go came at 02:59.**

**Phase B accounts (23 Nov, from 03:30).** Each slice was committed when its checks passed:
- **0121149: the schema.** 0001 as generated; 0002 with T24's count, the `'login'` purpose, the `sent_at` index and `codes`; plan 3.2 matches (normalised diff empty).
- **795b60c, f0bf70b: the PIN hash and `worker/`'s own package.**
  - The hash is the pepper, then scrypt, with the cost in each hash; `PIN_COST` is `alpha` or `library`.
  - `worker/package.json` and its lockfile hold Better Auth 1.7.18, the spike's exact package set.
- **b16ec21: the accounts work.**
  - `accounts.ts` builds one instance per request with `validateSchema` off, and the `/auth` routes, guards (data-A1), codes (data-A2) and `index.ts` are in.
  - `scripts/care-seed-admin.mjs` seeds the admin.
  - The `tests/api` harness runs the real Worker on a local D1, plus a smoke test.
- **9d39617: the API suite, 44 tests on the real Worker.**
  - The suite found two bugs, now fixed: T3's idle limits could never trigger (the library refreshed first), and a racing try's lock wrote no `locked` audit row.
  - `sessions.ts` holds the library-free contract, so the root `npm test` never loads Better Auth. `hygiene.test.ts` enforces that.
- **567a8b6: docs.**
  - The plan's 2.3, T2, T3, 5.1, 5.3 and open point 31 (pepper rotation isn't built).
  - The runbook's `PIN_COST`, `worker/`'s `npm ci` in the My care lines only, the seed in 3.10, and the breach step.

**How to run the API tests:** `( cd worker && npm ci --ignore-scripts )` once, then `GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh bash tests/api/run.sh`.

- **736ba3d: the hygiene rule matched its own text.** `9d39617` was committed with it failing: I had read only the API half of a combined log. A fresh worktree caught it.
- **3cf625a: fixes from a read-only review of the accounts code.** 3 reviewers and 3 verifiers; 38 findings, 37 confirmed, 1 uncertain.
  - **The two medium security fixes:** a PIN reset checks the code first (T20, auth-1); `checkCode` counts each try before comparing (codes-1).
  - **The medium test gap:** `tests/unit/care/db.test.ts` runs the SQL on the real migrations (data-A4, F3).
  - **The low ones in changed files are fixed;** the decisions below are the lead's.
  - **Both reviews' findings are committed with a status on each line:** `_handoff/JR-MY-CARE-REVIEW.md` (22 Nov, SR's code) and `_handoff/JR-MY-CARE-REVIEW-B.md` (23 Nov, phase B).
- **45ca7f1: three low findings from the first review, in files phase B changed:** data-A5, data-A10 and data-A12.

**Final state at 3cf625a (23 Nov, 05:29 by `date`):**
- **Checks:**
  - `tsc -p worker/tsconfig.json` passes;
  - the care unit tests pass (67);
  - the API tests pass (46) on the real Worker with a fresh local D1, and the T10 log scan is clean.
- **The lead's condition, on a fresh worktree at 3cf625a with only the root `node_modules`:**
  - `npm test` passes: 36 files, 2,853 tests;
  - `npm run check` gives 0 errors;
  - the release gate gives the same verdict and output as at 9e48e7c, on builds made in the same folder.
- **The public `dist/`:**
  - 9e48e7c and 736ba3d, built in the same folder, are byte-identical: 269 files, service worker version 0a54b57ecbde;
  - nothing the build reads changed after 736ba3d.

**Open, for the lead:**
- **t24-1:** after the third lockout, a stranger can use up a number's 5 codes a day (the caps cover every purpose), so the owner can't get a log-in code for up to a day. T24 says never over an hour. Options: a cap of their own for log-in codes, or log-in codes outside the per-number caps.
- **guard-1:** a right PIN racing an attacker's run clears the record, wiping wrong tries counted at the same moment, so up to 4 more PINs get checked. Fix (a conditional clear) or accept?
- **http-A11:** a verified worker can change their display name (`PATCH /me`) with no re-verification and no audit row, yet T5 has patients trust that name.
- **auth-9:** the library's sign-out swallows a failure to delete the session row, so a 204 can leave the session alive.
- **plan-1:** how long guard rows are kept, now that they must outlive their locks (plan 3.4, decision 5).
- **Open point 31:** `PIN_PEPPER` rotation isn't built.
- **F17:** T3's limits are in `sessions.ts` and the router, not `accounts.ts` as call 3 said, so the root tests never load the library.
- **test-1:** the concurrency tests can't prove the requests really overlapped. They pass if the Worker serialises them.
- **Idle checking costs:** one D1 write per active session every 5 minutes.

**Defaults JR took on review findings, for the lead to confirm:**
- **auth-4:** from the third lockout, log out everywhere answers `code_needed`. The owner logs in with a code first, which clears the record.
- **http-A12:** the library's `user.name` holds the placeholder `account`, so the display name lives only in `profiles` (plan 3.2 updated).
- **auth-1:** a PIN reset checks and spends the code before any account check, so only the code's holder learns whether the number has an account.

**Facts to know:**
- **`PIN_COST=library` has never run on workerd.** The API tests use `alpha`; the library's cost ran only in Node, in the unit tests.
- **The root `npm test` now needs Node 22's built-in SQLite** (`tests/unit/care/db.test.ts`). The repo pins Node 22.23.4, but `npm test` has no check-node step.
- **`tsc -p worker/tsconfig.json` now needs `worker/`'s `npm ci`.** Nothing in `scripts/`, `package.json` or HANDOVER runs it.
- **0001 with `validateSchema: false`:** the API suite writes and reads `user`, `account` and `session`; `verification` is unused. No `getMigrations` check against the real options was run. `validateSchema: false` was kept, as call 2 said, because the suite passes.

**Report sent at 05:35. The lead reviewed it at 05:36, with calls 1 to 8 (above) and the go for phase C after them.**
- **74d82b2: the eight calls and three facts.**
  - The log-in codes' own cap.
  - Renamed workers go back to unverified, with `name_changed` added to 0003.
  - Log-out checks that its row is gone.
  - DELETE takes a JSON body.
  - Plan and runbook notes.
- **Checks:**
  - the Worker's type check passes;
  - the care unit tests pass (69);
  - the API tests pass (47) at the alpha's cost, and again with `PIN_COST=library` on workerd.

**Phase C (from 05:48).** A read-only understanding pass of the design files, the plan and the site comes first, then a sliced build plan.

**Phase C slices** (plan: `_handoff/JR-PHASE-C-PLAN.md`; one commit each, on 9e48e7c, never rebased):
- **2c0a69a: the plan.** Slices C1 to C12, the copy inventory, decisions D1 to D4 and defaults B1 to B28.
- **d2005b2, C1:** Manila time (`worker/time.ts`), the reviewed lists (`worker/labels.ts`, all `[REVIEW]`) and the record's input checks.
- **5cd563c, C2 to C3b:** the patient's record API (19 routes) on the real schema and the real Worker. Care unit tests 117, API tests 51.
- **C4: the switch and the four pages.**
  - `TBPH_CARE` (default off) adds `/care`, `/fil/care`, `/care/account` and `/fil/care/account` from `src/care-pages/`. The switch is read from the environment only: a `.env` file that sets it stops the build (B22).
  - The care copy is in `src/content/mycare.ts`, `account.ts` and `careChrome.ts`, generated from the design's own literals and checked by the parity test. The release gate counts care strings in a care build only (B12).
  - The views use BaseLayout with a new `noindex` prop, show the test banner unless `TBPH_PRODUCTION=true` (B15), and import `care.css`, which only they import. My care opens on its loading state; the account page's column is empty until C7.
  - `/fil/care/account`'s `<title>` shows the English title while W28 is open: a page needs a title.
  - `check-links` checks that a public build has none of the four pages.
  - **Node:** this shell's PATH now starts with Homebrew's Node 20, which can't run the gate's tests (`ERR_UNKNOWN_FILE_EXTENSION`). Put `~/.nvm/versions/node/v22.23.4/bin` first.
- **C5: the tab and the nav.** In a care build only (`features.care` from `TBPH_CARE`), My care shows as the fifth tab, and after Data in the header and footer, as SiteHeader.dc.html and SiteFooter.dc.html order them. It is never a shortcut, and never in `ROUTES`, so the sitemap and precache don't list it. The labels come from `careChrome`, merged into the header, footer and in-place JSON only in a care build, so public pages are unchanged.
- **Proof for C4 (1760ee4) and C5 (b4d5a03)**, built one after the other in one scratch worktree (`same`, in the session scratchpad outside the owner's Documents folder, so the move doesn't touch it; `git worktree list` shows its path), with `env -u TBPH_CARE SITE_URL=https://tb-ph.pages.dev TBPH_PRODUCTION=true TBPH_CHECK=false`:
  - the public `dist/` of each is byte-identical to 9e48e7c's: 269 files, no line of `diff -r`;
  - `npm run launch-check` and `npm run release-check` print the same as at 9e48e7c (release-check exits 1 on the sample build's 2 blocking items, review and sample, as at 9e48e7c);
  - in that worktree (root `node_modules` only, no `worker/node_modules`) at b4d5a03: `npm test` passes (3538) and `npm run check` has 0 errors;
  - a care build there (`TBPH_CARE=true TBPH_PRODUCTION= TBPH_CHECK=false`, sample data) passes `check-budgets` (34.9 KB of JS at most), `check-links`, `check-dashes` and `build-sw` (57 of 61 entries). It has the four pages, each noindex with the banner. Home shows My care in the header, tab bar, footer and in-place JSON.
- **B23, built after C7:** `scripts/care-assets.mjs` finds the `_astro` files only the care pages use (what their HTML names, followed through each script's imports); `build-sw.mjs` leaves them out of a care build's precache. Public builds don't call it.

**Parked at 13:10 (23 Nov, by `date`), as the lead asked at 13:03.** C5 is the last slice done; C6 (the form sheet and care CSS) is next and not started. Clean tree, nothing running.
- After the restart: work in `~/Documents/tb-health_work/tb-health-sr`, with Node 22.23.4 first on PATH.
- The scratch worktree above is detached at b4d5a03. If the new session can't use it, `git worktree remove` it before making another. The `dist/` baseline must be rebuilt in whichever folder the next proof uses (a build made before the move doesn't count against one made after it).


**Resumed at 13:12 in the moved folder; the lead's go to carry on came at 13:15.**
- **C6: the form sheet and care CSS.**
  - `src/islands/care/FormSheet.tsx` (D1, care-only): Cancel, the title and Save in a `<form novalidate>`, a busy Save, and one alert line. It is a bottom sheet on phones and a centred card from 45em. The drag, Escape, scrim, Back, focus and inert handling are BottomSheet's, with `src/lib/sheet.ts` unchanged. `PickList` (radios, or checkboxes with boxes) and `Field` come with it.
  - `care.css` has the design's My care classes for phase C (not phase D's, and not `.c-pin` or `.c-switch`, which come with C11 and never), on the site's tokens. The care-only tokens `--skel` and `--sheet-fill` live on `main.care` and the sheet. `.c-swap` drops theme.css's visibility transition, so the island makes the hidden half inert.
  - The phone-feel, depth and care-pages tests name the care file and sheet explicitly.
- **C7: the account page's log-in, signed-in panel and log-out** (`src/islands/care/Account.tsx`, `src/lib/care/api.ts`, `phone.ts`, `login.ts`).
  - The page asks `GET /me` first and shows nothing until it answers. Signed in: the panel (signedH, signedAs, Open My care for a patient, My care's emergency line (B18), Log out). Otherwise the log-in form (no "I am" switch, B19). A failure other than 401 also shows W30.
  - A patient's log-in goes straight to My care, unless T24's notice (W22) has wrong tries to report; then, and for workers and admins, the panel shows.
  - Refusals show the owner slots W19 (invalid_login), W20 (locked; `{minutes}` from Retry-After) and W21 (code_needed). For code_needed the page asks for a log-in code and shows a code field labelled with sign-up's `otp`, with `resend` and `resent`. **Reusing those three strings is a default the owner must confirm (W21's note).**
  - Log-out sends `{}`; a 401 counts as logged out; a 500 shows W29. Coming back to a page the browser kept in memory re-checks the session.
  - The error line carries `data-error` with its key, so tests can see which owner slot shows while the slots are empty.
- **C8: My care, part 1** (`src/islands/care/MyCare.tsx`, `src/lib/care/format.ts`).
  - States: loading (the skeleton, rendered at build time too), failed (errText, Try again), signed out (outLede, Log in; Create account waits for C11), a verified worker (docLede, Log out), and W4 for an admin, an unverified or suspended worker, or a patient without consent (h1, the owner's wrongRole, safety, Log out). The island asks `/me` only after a 403, and once at the start for "Hello, {name}".
  - Today's medicines with Mark and Undo; a 409 or 404 reloads the record (B21); a failure keeps the mark as it was (W2). No reminder row (N5). With none, noMeds and Add a medicine open the medicine sheet (B5).
  - My stage with the stage sheet (a radio list); with no stage, no step text and no bar (D3); the progress bar's width set through CSSOM.
  - The month view from `/care/month`, from the treatment start's month to this month; the next visit, with See this place only for a listed place; then the safety line and Log out. My care's Log out shares the account page's W29.
  - Dates use the design's locale, en-PH or fil-PH ("Nov 23, 2026"), as calendar dates; instants show in Manila (B16).
- **C9: My care, part 2.**
  - How I feel: the sheet's checkboxes, where "I feel fine" clears the others; the server's `flagged` picks feelToday2, otherwise feelTellHw shows for any complaint (B17). Last time's line when there's nothing today.
  - The missed-dose card for the newest unexplained missed day, with the Why sheet (radios).
  - My weight: no date field (B4), the change from the first weight (B2), the trend's bars through CSSOM. More than one decimal shows W7 (eKgDecimals); out of range shows eKg.
  - My records: three tabs, the first page of each (B20); the consultation and result sheets; Remove ends a medicine today (D2) and hides it from the list. No retract UI (W10).
  - Questions (qWait until answered), and People I live with (eHome; a blank under-5 count is 0, B24; eHome5; W6 for a total over 40 or not whole).
  - Sheet saves keep the sheet open with what was typed on any failure: W1 (eSave), W5 (eTooLong) or the design's own error.
- **Review of C6 (c4d56a4):** 12 of 14 findings confirmed and fixed or already fixed, one refuted; `_handoff/JR-MY-CARE-REVIEW-C.md`. **Open for the lead:** care-3, the sheet head's grid squeezing Cancel and Save under a long title at 320px, which is theme.css's own grid.
- **C10: browser tests on a care build** (`tests/e2e/care/`, the `care` Playwright project, `npm run test:care`).
  - `npm run test:care` builds the sample as the alpha does (`TBPH_CARE=true`, `TBPH_CHECK=false`, not production), runs the care project, then rebuilds the plain sample. The API is answered at the browser context from synthetic fixtures (`tests/e2e/care/api.ts`), so requests the service worker passes on are answered too.
  - 21 tests: the record in both languages, with axe; Mark and Undo; the failed state and Try again; the banner and emergency line in every signed-in state (the worker view gained the safety line, P:785); How I feel at 390×640 and 320×568 (the last choices reachable, Save in view); "I feel fine"; a sheet opened right after another closes; a refused save keeping what was typed; the weight and household checks; axe on every sheet; keyboard focus in and out; the stage's radio keys; log-in (wrong PIN, then right), the number check, Back after log-out (T12), storage (only `tbph-lang`) and the service worker's caches (no `/api` or `/care`, T11).
  - **Found:** a care build *with* Check goes over the precache budget (62 of 61). The alpha builds without Check, so it passes at 57; a future build with both needs the budget or the chunking looked at.
- **C11: sign-up** (`src/islands/care/Account.tsx`, `src/lib/care/signup.ts`).
  - The account page opens on sign-up, as the design does; `/care/account#login` opens on log-in (My care's "Log in" link uses it). The mode switch shows on step 1 and in log-in mode.
  - Five steps, each moving focus to its heading and the page to the top; Back; the step line. Step 1's role list is a radio group (one Tab stop, arrow keys); a health worker adds an invitation code. Step 2 asks for the sign-up code (`POST /auth/code`). Step 3 shows "Sent to {p}." plus the owner's test-code hint (W17), with Send a new code. Step 5 has the consent tick, the 18+ tick (W16: label, error and place are the owner's; it sits under the consent), and the privacy link.
  - One `POST /auth/signup` at the end, with `NOTICE_VERSION`, which a unit test ties to the Worker's. A refusal sends the person to the earliest step that owns a failing field, with everything typed kept.
  - Next is pinned above the tab bar until the nav's width (1140px English, 1240px Filipino), so `breakpoints.test.ts` now counts care.css among the per-language files.
  - My care's signed-out state shows Create account and Log in (B11's hold ends).
- **MC1 (313dab9): the owner's error lines.** The owner approved the English of the lead's drafts for 16 owner slots (W1, W2, W5 to W7, W19 to W27, W29, W30); the Filipino is the lead's draft, for the Filipino review. At the lead's request (a one-off exception), `docs/decisions.md` gained MC1, quoting each string; `docs/copy-overrides.md` lists the ids. New keys: eLocked1 and wrongTries1 (the English for 1), eOffline (W30 with no connection). `{max}` comes from `src/lib/care/limits.ts`, tested against the Worker's handlers. **Don't edit MC1:** any change comes from the lead as a new entry. When main is merged in, keep main's R5, V36 and V37 and put MC1 above them.
- **MC2 to MC7: the rest of the alpha's wording,** each the owner's yes to the lead's drafts on 23 Nov (the same one-off exception; don't edit them, changes come as new entries):
  - **MC2:** W15 My care's offline page (built now: `/care/offline` and `/fil/care/offline`, precached in a care build only, served by the care service worker when a care page can't load; laid out as the site's offline page, with no care.css), W18 rPatient "Patient", W28 the account page's title, and three Filipino respellings of MC1 ("koneksiyon").
  - **MC3:** the Filipino descriptions of both care pages (W8, W28).
  - **MC4:** W4 wrongRole, and W16's 18+ tick (label, error, and its place: after the consent, just above Create account; the privacy link sits between them, as in the design).
  - **MC5:** W17 the test-code hint; **MC6:** the consent's "Draft" marker; **MC7:** the test version's privacy note, which the privacy link opens in place. All three show in the alpha only, under the banner's own rule (`TBPH_PRODUCTION` not true; the static page can't read the Worker's `ENVIRONMENT`).
- **Still owner slots:** W33 and W34 for production only (the DPO, decision 5). The alpha needs no more wording.
- **C12: records.** MY-CARE-PLAN 2.4 (the copy's place, B12), 3.2 (the patients row at sign-up, B1), 5.3 (`GET /care` as built, B2; the reminder not built, B3; `starts_on` optional, B5), 6.2 (the care-only sheet, D1), and RUNBOOK 4's lines for reviewing My care locally.

**Phase C done (23 Nov, 17:24 by `date`).**
- **1d9d16d: MC2 to MC7** in one commit. The lead checked and accepted it at 16:55:27.
- **2d0b168: fixes from the second review** (C7 to C12 and MC1). `_handoff/JR-MY-CARE-REVIEW-D.md` gives each finding's status. Count: 23 confirmed, 1 uncertain, 2 refuted, 1 confirmed for half. Every confirmed finding is fixed, and so is the uncertain one, mycare-bfcache-stale, together with priv-2.
  - **Account page:**
    - one reset of everything typed, on log-out, on a signed-out re-check, and before a patient leaves for My care;
    - the error line scrolls into view;
    - a refused log-in that carried a code clears it and sends a new one;
    - the same number keeps its unspent sign-up code;
    - busy guards both resend buttons;
    - changing the number drops the log-in code field.
  - **My care:**
    - only the newest answer of each kind counts, and only from the same session;
    - a 401 on any part shows the signed-out state, and a 403 shows the record's own answer;
    - sign-out clears the record, records, month, name and sheet;
    - a page restored from memory shows the loading state first;
    - after Mark or Undo, focus moves to the dose's other control, and Undo carries "Taken at" as its description. After Remove it moves to Add, and to the heading if focus was lost;
    - Remove retries once with the record's today on a 422;
    - **a failed Remove shows W2's line (eMark).** This is the lead's call, at 16:55:27.
  - **Also:** scroll padding while Next is pinned; `stripSteps` with unit tests; e2e tests for focus, eSave in view, axe on the result and medicine sheets, a restored page (T12), and a worker's sign-up then log-out.
- **Checks at 2d0b168 in this folder:**
  - `npm test` passes (3595);
  - `npm run check` gives 0 errors;
  - `npm run test:care` passes (28).
- **Proof at 2d0b168,** built in the same scratch worktree as 9e48e7c (`same`, in the session scratchpad; `git worktree list` shows its path), with `env -u TBPH_CARE SITE_URL=https://tb-ph.pages.dev TBPH_PRODUCTION=true TBPH_CHECK=false`:
  - **The public `dist/`** is byte-identical to 9e48e7c's: 269 files, no line of `diff -r`.
  - **`launch-check` and `release-check`** print the same as at 9e48e7c. release-check exits 1 on the sample build's 2 blocking items, review and sample, as it did at 9e48e7c.
  - **In that worktree** (root `node_modules` only), `npm test` passes (3595) and `npm run check` gives 0 errors.
  - **A care build** passes `check-budgets` (35.0 KB of JS at most), `check-links` and `build-sw`. That's 59 precache entries, the two offline pages among them; the four care-only `_astro` files are left out (B23).
- **The API suite:** 51 passed at 5cd563c. Nothing under `worker/` or `tests/api/` has changed since, so it wasn't rerun.

- **799800c: one more fix after the lead's acceptance at 5b63802.** A read-only check found that review D's code-kept rule kept a spent code. `postSignup` can refuse after the code check: a 422 for an invitation another sign-up used first, or a 500. Now only a 422 on the typed fields, the invitation aside, keeps the code. New browser tests cover the kept-then-dropped code and Remove. Checks: `npm test` 3595, `npm run check` 0 errors, `test:care` 30. The public `dist/` is still byte-identical, and the gate output is unchanged. **The lead accepted it at 17:32:34, and phase C ends at 799800c.**

**Open, for the lead** (the lead's answers at 17:26:52 are under "Phase D" below):
- **care-3:** the sheet head's grid squeezes Cancel and Save under a long title at 320px. The grid is theme.css's own.
- **Check plus care is over the precache budget.** A care build with Check was 62 of 61 before the offline pages, which add two more entries; it hasn't been rebuilt since. The alpha builds without Check.
- **W33 and W34** are for production only (the DPO, decision 5).

**Phase D (the lead's go at 17:26:52, 23 Nov).** Sharing (migration 0006), the health worker's view, and the rule. Plan it as phase C was planned: slices in build order, the copy inventory and the decisions. Build on the plan's defaults (V36), and send the lead only what blocks a slice. Clinical items keep their [REVIEW] marks for the doctor (plan section 12). New wording goes to the lead as W items.
- **care-3:** phase D's first small commit, a fix in care.css scoped to My care's sheets. The title may wrap, and Cancel and Save keep their size. It comes with a browser test at 320px on the longest title in both languages, plus the public `dist/` proof.
- **Check plus care over the precache budget:** no change now. Record it in the plan's open points for the first release that ships Check and My care together.
- **W33 and W34:** no change.
- **My care isn't ready for main:** stay on 9e48e7c, with no merge. Keep the scratch worktree for phase D's public proofs.
- **After phase D,** unless the owner names a DPO (decision 5), the builder moves to the owner's next project. So this file must stay current enough for My care to be picked up again later.

- **D0, care-3 (90e5133).** care.css sizes Cancel and Save to their own width, and the title takes what is left and wraps. A browser test at 320px opens the consultation sheet, the longest title in both languages; it failed on the old rule. Checks: `npm test` 3595, `npm run check` 0 errors, `test:care` 32. The public `dist/` is byte-identical, and the gate output is unchanged.
- **The owner confirmed phase D** ("ok continue with phase D", relayed by the lead before 18:15:18).
- **The schedule (the lead, 18:22, the owner's priority):**
  - **Deadline:** Wednesday 25 Nov, 15:00.
  - **Tonight:** a short plan, with every blocking decision in one batch; everything else takes V36's defaults.
  - **Slices:** each is complete, tested and committed on its own, so any stop point is clean.
  - **Wednesday 12:00:** no new slice starts. Finish the one in progress, then review what's built, fix it and run the final proofs, one heavy job at a time.
  - **Wednesday 15:00:** the final commit and the one phase D report. Review findings not fixed by then go in this file as open.
  - **The owner may keep the builder on** until phase D is done; the lead will say.
- **Before the final commit:**
  - **Name scrub:** the branch may be pushed to the public repo as a backup, on the owner's yes. Remove account, usage and other-project names from the committed files, using "the owner" or "another project" instead. Paths that CLAUDE.md already gives can stay. Show the `git grep` in the report.
  - **This file:** keep it current.

- **The phase D plan:** `_handoff/JR-PHASE-D-PLAN.md`. It was written read-only from four maps (design, plan, code and copy, kept in the session scratchpad), checked against the sources, and committed as drafted.
  - **Slices:** D1 to D6 are the Worker (the rule, 0006, `SHARED`, the patient's sharing routes, the worker's reads, the worker's writes and the access matrix). D7 to D11 are the pages (My patients' shell and the ways in, the list and record, the sheets and typed redeem, My care's sharing card, QR). D12 is browser tests, and D13 is records, the name scrub and a section on picking My care up again.
  - **If time runs short,** cut from the end, never half a slice: D11 first, then D10's code sheet, then D9.
  - **Blocking (one batch to the lead):** DQ1 is the QR library and blocks D11. DQ2 is the share preview step and blocks D10's code sheet. W35 to W58 are grouped by slice; most are error lines with `owner` slots meanwhile.

- **The lead's answers to the plan (18:35:58).** The slices, the cut order, the floor (D1 to D8 plus D13) and the deadline stand.
  - **DQ1:** `qr@0.7.2`, vetted as the plan says: `--before=2026-11-09`, `--ignore-scripts`, a one-package lockfile diff, then `npm ci` and `npm audit` through the guard. D11 stays the first cut.
  - **DQ2:** two steps in the one sheet, the worker's name and facility and then confirm, so T5's check stays. W46's words are with the owner, and the code sheet is held until they come. W47 (T23) stays an owner slot for production, with the DPO, so step 2 ships without it.
  - **Reuses, all of approved lines:**
    - W37: `myCare.safety`.
    - W38: `eLogout`.
    - W39: the care offline page as it is. Its "your record" wording goes on the later list.
    - W40: the list gets DR's errText; a record that fails gets W30's line.
    - W41: `eSave`.
    - W42: `eTooLong`.
    - W44 and W48: W23 (`eCodeInvalid`), one answer for no one, unverified, suspended and malformed alike.
    - W45 and W49: W20 (`eLocked`).
    - W50 and W52: W2 (`eMark`).
  - **W55 to W58:** no controls this week. API only, as B8 did.
  - **Defaults DB1 to DB35:** accepted, except DB33. Patients can't scan in My care, so the lead asked the owner for a trimmed codeNote (W59). Until it comes, codeNote is an owner slot, and the worker's card shows no QR for patients to scan.
  - **With the owner, as one batch:** W35, W36, W43, W46 (line and button), W51, W53, W54 and W59. Each ships as an owner slot until the lead sends the decision.
  - **The doctor's items** go in this file, as report only (D13).

- **The name scrub (d0098f3)** and **MC8 (badda0c)**: the lead checked both. MC8 is the owner's approval of W35, W36, W43, W46 (line and button), W51, W53, W54 and W59, recorded above MC7 with the keys they will use. With W46 settled, D10's code sheet is no longer held. The lead left decisions.md's older lines, main's files and two of SR's commit messages as they are.
- **The owner, through the lead (18:36):** "Finish all of it first." Build all of phase D, D1 to D13, even past Wednesday, while still aiming for Wednesday.
  - One backup push of build/18-my-care on Wednesday, at a commit the lead checks.
  - By Wednesday 14:30: a committed point with a clean tree, the unit tests and check passing. Send the lead its full SHA and the scrub's grep.
  - If phase D will run past Wednesday, tell the lead by 12:00 with an estimate.

**Phase D slices:**
- **D1, the rule:** `worker/rule.ts`, `needsCheckIn(history, now)`, pure.
  - Missed days come from `record.ts`'s `days()` over W. The flag walk goes through each day's saves, superseded ones included.
  - The status is the prototype's, with no stage getting the rule (DB16).
  - Its windows are named [REVIEW] constants in `labels.ts`: `RULE_DAYS`, `RULE_MISSED`, `FLAG_DAYS`, `COMPLAINT_DAYS`.
  - `tests/unit/care/rule.test.ts` has 17 tests: examples A to H, the flag walk, the stages, the past-day invariant, and 400 random histories against a slow version written from plan 4.3 alone. They reach every status, open and cleared.
  - Checks: the Worker's `tsc` passes, and `npm test` passes 3612.

- **D2, 0006 and the sharing data layer:**
  - `migrations/0006_sharing.sql` has plan 3.2's `shares` and `patient_codes` verbatim, plus `patient_codes_patient` and `share_tries` (DB7).
  - 0003 and `AUDIT_ACTIONS` gain `share_code_replaced` (DB12).
  - `worker/db/sharing.ts` has `workerByCode`, `addShare`, `liveShares`, `stopShare`, `issuePatientCode`, `redeemPatientCode`, `countTry`, `failRedeem` and `clearFailures`.
  - Each audit row is a conditional insert in its change's batch, so a repeat or a race writes none. No target holds a code or an HMAC.
  - `tests/unit/care/sharing-db.test.ts` has 11 tests on the real migrations.
  - Checks: the Worker's `tsc` passes, and `npm test` passes 3623.

- **D3, `SHARED`:**
  - `access.ts`: `SHARED` checks the role (403 `wrong_role` for a patient or an admin, DB2). `shareScope`, the second and last maker of a `PatientScope`, checks verified, not suspended and a live share together.
  - The router runs `shareScope` after `admit` with `{pid}`, and answers 404 for every failure (DB1). `compile()` refuses a `SHARED` route without `{pid}`.
  - `/me` gains `suspended` for workers (DB17).
  - Tests: the `SHARED` case table on the SQLite world in `router.test.ts`, and `scope-types.test.ts` (three `@ts-expect-error` lines that the Worker's `tsc` must refuse).
  - Checks: the Worker's `tsc` passes, `npm test` passes 3626, and the API suite passes 51 with 0006 applied, with T10's log scan clean.

- **D4, the patient's sharing routes** (`worker/routes/sharing.ts`, all `PATIENT`):
  - `POST /care/shares/preview` and `POST /care/shares` answer 404 for any code with no verified, active worker, and 422 for what can't be a code (`Fields.code`).
  - `DELETE /care/shares/{shareId}`: 409 if already stopped, 404 for any other id.
  - `POST /care/patient-code`: `TBPH-XXXX-XXXX` for 10 minutes.
  - Lookups are counted before the code is checked; over 10 an hour is 429 `too_many` with `Retry-After`.
  - `GET /care` gains `shares`, newest first, in `careRows`' one batch.
  - Tests: `tests/unit/care/sharing-routes.test.ts`, and `tests/api/sharing.test.ts` (a worker on `phone(0)` through the new `workerCookie` helper).
  - Checks: the Worker's `tsc` passes, `npm test` passes 3633, and the API suite passes 55 with T10 clean.

- **D5, the health worker's list, record and redeem** (`worker/routes/patients.ts`, `worker/db/worker-view.ts`):
  - `GET /worker/patients` (WORKER) makes one batch across the worker's live shares, with one `record_viewed` row and no patient. Each row has the stage, the month in treatment, the 7 days, complete and counted, plus the rule's status, `open` and reasons. The order is check, ok, new, done, then name; the counts are all, check, feel and ok.
  - `POST /worker/patients` (WORKER) redeems a patient's code, counted first. A wrong, expired or used code is 404, the 5th in a row locks redeeming for an hour (429), and an existing share is 200.
  - `GET /worker/patients/{pid}` (SHARED) is the record as the design's detail shows it, with 14 days, the summary, today's doses and the groups. Feelings and weights show the newest 5, the other lists the newest 50. It writes `record_viewed` with the patient.
  - 0006 also adds `weights_patient` and `missed_reasons_patient`: without them, a patient's own page and the record scanned every patient's rows (found by the index test).
  - Tests: `tests/unit/care/worker-view.test.ts`, which has 200 patients in one batch with every list query on an index, plus the API test on workerd.
  - Checks: the Worker's `tsc` passes, `npm test` passes 3641, and the API suite passes 56 with T10 clean.

- **D6, the worker's writes and the access matrix:**
  - `SHARED` routes: notes (a consultation dated today, by the worker's name, DB11), stage, check-ins (now, answering with the new status, DB14), and answers (once; 409 `already_answered`; 404 if taken back).
  - API only, with no design control yet (DB21): medicines (add, and end any), and ending the share.
  - `WORKER`: `POST /worker/share-code`. The old code names no one at once, audited as `share_code_replaced` with no code.
  - `GET /admin/workers` gains `live_shares`.
  - Every worker write is audited in its batch. `db/care.ts`'s writes take an `also` hook, and patient routes pass none (B9).
  - **Found and fixed:** conditional audit rows written after their change could match a repeat at the same instant by the same person, giving two rows. They now go just before the change, on its own condition (`db/audit.ts` `auditWhen`), and `stopShare` follows the same rule.
  - **The access matrix** (`tests/unit/care/access-matrix.test.ts`) runs every route against ten callers on the real schema. It has a parity check against `ROUTES`, mismatched child ids (404) and T8 on the new writes, and a mutation check showed it fails when an expectation is wrong. `worker-writes.test.ts` covers each write, its audit row and T9's markup kept as typed.
  - API on workerd: each write once, the new code, and T1 and T5 (after a PIN reset or a rename the record is 404 until the worker is verified again).
  - `care-client.test.ts`'s limit check now finds the medicine limits in `medicineFields`, the field check that both medicine routes share.
  - Checks: the Worker's `tsc` passes, `npm test` passes 3651, and the API suite passes 60 with T10 clean.

- **D7, My patients' page and the ways in:**
  - `/care/patients` and `/fil/care/patients` are care pages like My care: in `CARE_ROUTES`, `CARE_PAGES` (kept out of the precache) and `check-links`' care list, noindex, with the banner and a 1180px column (`.c-wrap--wide`, DR:41).
  - `src/islands/care/Patients.tsx` has the loading state, the failed state (errText, Try again; W40), the gate for anyone signed out, a patient or an admin (DB24), and W36 (`notAllowed`, MC8) for a worker not verified yet or suspended. Every signed-in state shows the emergency line (W37) and Log out (W38). The list itself comes in D8.
  - `src/content/patients.ts` is generated from Doctor.dc.html: `myPatients` (the design's keys, without DB25's demo lines, plus MC8's), `careStatus` and `careHow`. `careMeta` gains the page's title and description (MC8's Filipino). All three exports join `CARE_DICTS`, and a test now fails if a care dictionary is missing from it.
  - The ways in (DB17, DB23): My care's worker view and the account panel gain goDoctor, and a verified, active worker's log-in goes to My patients. A suspended worker gets W4 on My care. `/me`'s `suspended` is in the browser stub.
  - `scripts/serve-dist.mjs` reads `! Name` lines through the new `scripts/headers-file.mjs`, with a unit test (DB27).
  - `useStyle`, `Bar` and `Spark` move to `parts.tsx` in D8, not here: D8 is the slice that first shares them, and it runs `test:care` too.
  - The care build precaches 60 files of the 61 budget: the shared `types.js` chunk is now precached in the care build only. The public build is unchanged. Watch this from D8 on.
  - Checks: `npm test` passes 3922 and `npm run check` has 0 errors and 0 warnings. `test:care` and the public proof run at this commit in the scratch worktree; their results go in D8's entry.
  - **Proof at 83e5da6** (the scratch worktree): with `TBPH_CARE` unset, `dist/` is byte-identical to 9e48e7c's (0 diff lines, 269 files), and the gate's and release check's output match the baseline (the release check stops on its 2 open items, as at the baseline). In that fresh folder `npm test` passes 3922, `npm run check` has 0 errors and 0 warnings, and `test:care` passes 42.

- **D8, My patients' list and record (read only):**
  - `src/lib/care/patients.ts` words the API's answers: a row's meta line (the stage with "month {m} of {t}", and weekSum or noDoses), the why line (whenever the API says `open`, whatever the status, DB16), the chips' filter (DB19) and the record's groups in DR:349's order. Nothing there works out a status; that is the Worker's (4.1).
  - `Patients.tsx` shows the chips with the API's counts, the rows (name, status, stage, 7 dots, count, why), none, the key, the emergency line and Log out. The record has its header (name as an h2 that takes focus, status, "Last updated" in Manila, the why line, the last check-in), the Stage card (no step text, label or bar without a stage, as phase C's D3), the 14 days card and the nine groups.
  - Two panes from 64em with the first patient open; one below it, where a pick scrolls to the top and focuses the name, and Back focuses the list's h1 (DB26). The chosen patient lives in the island, never the URL.
  - A record that fails shows W30's line (offline or unavailable) and Try again (W40). A 404 or 403 on a record reloads the list (DB22).
  - `care.css` ports theme.css:817-823 and :871-897 and replaces DR's inline styles. Its hover rules sit behind the hover gate, before the pressed chip and the open row as in theme.css. `.c-pane`'s `100dvh` is named in `phone-feel.test.ts`.
  - `useStyle`, `Bar` and `Spark` moved from `MyCare.tsx` to `parts.tsx` (DB28), so My care's bar and weight trend are covered by this slice's `test:care`.
  - The design's Add a patient, Log a check-in, Update stage, Add a note and Answer buttons come in D9 with their sheets, so no button does nothing in between.
  - Tests: `tests/unit/care-patients.test.ts` (rows, why line, filter, groups empty and full); `patients.spec.ts` gains the list, chips and filters, the record's cards and groups, one pane at 390×640 and 320×568 with focus on pick and Back, two at 1280, W30 and Try again, a stopped share, a restore from memory, Filipino, axe and no sideways scroll. The browser stub answers the list and each record from three made-up patients.
  - **Found and fixed while testing:** after a restore from memory the same patient was selected again, so the record stayed on its loading state; the record now loads again whenever the list does. A patient whose share stopped now leaves the list at once.
  - The care build precaches 59 files of 61 (60 at D7: the shared parts are care-only chunks now). The plain sample build is unchanged in this folder (61 files, version `a5ae9c205264`, as at D0). D7's run in the scratch worktree gave another version for the same files: chunk hashes depend on the folder, which is why the public proof always builds in one folder.
  - Checks: `npm test` passes 3928 and `npm run check` has 0 errors and 0 warnings. In the main folder's `test:care`, My care's 32 tests passed, and then the local server stopped answering (empty response, then connection refused) and the 18 My patients tests failed to connect. The guard didn't stop that job, and the server logged no error, so the cause is not known. Run alone, the 18 passed. A server left over from a run the guard had stopped earlier was found later in the scratch worktree and stopped; Playwright reuses a server it finds on its port (`reuseExistingServer`), so a leftover may have been involved. The proof script now refuses to start while one is running there.
  - **Proof at 12312ff** (the scratch worktree): `dist/` byte-identical (0 diff lines, 269 files), the gate's and release check's output as the baseline, `npm test` 3928, `npm run check` 0 errors and 0 warnings, and `test:care`'s steps run one by one: 50 passed in one run.

- **D9, My patients' sheets and Add a patient by typed code:**
  - The five sheets on My care's `FormSheet` (DR:147-197): Add a patient, Add a note, Update stage, Log a check-in (fHow as a `<select>` with careHow's labels) and Answer (the question shown above the field). The record gains Log a check-in, Update stage, an Answer link on each unanswered question (described by the question) and Add a note; the list's title row gains Add a patient.
  - **Add a patient:** "Show my code" shows the worker's code as text from `GET /worker` with codeNote (MC8), Close and no Save. No QR there (DB33). "Scan their code" is the typed field only, with Add; the camera comes in D11. A redeemed code reloads the list and opens the new patient's record (DB5).
  - **Errors, as the lead decided:** blank fields have the design's own lines (eScan, eNote, eFollow, eAns). A failed save is W41 (`myCare.eSave`) and keeps what was typed (P:801). Too long is W42 (`myCare.eTooLong`), with `{max}` from `LIMITS`, now also tied to `postNote`, `postCheckIn` and `postAnswer` by `care-client.test.ts`. An answer someone gave first is W43 (`eAnswered`, MC8). A wrong, expired, used or malformed code is W44 (`account.eCodeInvalid`), and too many tries W45 (`eLocked`, `eLocked1`, both filled). A 404 on a write closes the sheet and reloads the list (DB22); a 403 reloads it to W36.
  - After a save, once the sheet has gone and the reloaded record has landed, focus that was lost (an Answer button gone with its question) goes to the record's name.
  - **Two new W items for the phase D report** (meanwhile lines in place, nothing blocked):
    - **W60:** the worker's own code failing to load in "Show my code". Meanwhile W30's line (`eUnavailable` or `eOffline`), as W40 has for a record.
    - **W61:** a note's next visit before today (422 `before_today`). Meanwhile W41's `eSave`, with what was typed kept; the date field's `min` is today.
  - The browser stub keys `fail` and `reply` by method too (`POST /worker/patients`), can delay an answer and send headers (Retry-After), and answers `GET /worker`, a redeem and the four writes.
  - Tests: `patients.spec.ts` gains each sheet saved and refused with what was typed kept, the code tab and the typed redeem (W44, W45 at 15 minutes and at 1), W43, a past next visit, a 404 on a write, focus after the Answer button goes (with the record's answer delayed), T9's markup shown as text, and each sheet at 390×640 and 320×568 with Save in view and axe.
  - Checks: `npm test` passes 3931 (after a comment naming the Worker's labels file was reworded for `labels.test.ts`), `npm run check` has 0 errors and 0 warnings, and `test:care`'s steps pass 59. The care build precaches 59 files of 61; the plain build is unchanged (`a5ae9c205264`).
  - **Proof at 30c8fb5** (the scratch worktree): `dist/` byte-identical (0 diff lines, 269 files), the gate's and release check's output as the baseline, `npm test` 3931, and `npm run check` 0 errors and 0 warnings. `test:care` ran in the main folder on the same code except for the reworded comment.

- **D10, My care's sharing card and the code sheet:**
  - "Who can see my record" (MC:221-233) after People I live with: shareH, shareNote, each live share's name and "Sharing since {d}" (Manila), and Stop sharing, described by the name. Rows are `.c-share` classes, not the design's inline styles.
  - **Stop sharing** ends it at once, with no confirmation (MC:226; P:730). A 404 or 409 means it's gone already, so the record loads again (DB5); focus goes to Enter a code. A network or server failure shows W50 (`myCare.eMark`) and keeps the share.
  - **The code sheet, two steps in one sheet (DQ2):** step 1 is the design's (shareCode, codeLabel, Save; eCode when blank) and posts `/care/shares/preview`. Step 2 shows W46's question (`shareAsk`, MC8), the health worker's name and facility, and Save becomes `shareConfirm`; focus moves to the question. Share posts `/care/shares`, closes the sheet and reloads. A wrong, unknown, unverified or suspended worker's code is W48 (`account.eCodeInvalid`), too many tries W49 (`eLocked`, `eLocked1`, filled). W47 (T23's notice) stays an owner slot for production; step 2 ships without it.
  - **The facility's name** comes from the site's own `/data/facilities.json` through `src/lib/care/facility.ts`, which imports nothing from `src/lib/core` (DB9). `tests/unit/care-facility.test.ts` ties its path to `FACILITIES_URL` and its title case to the Places pages' for every row of both committed lists. Without the list or the id, the worker's name shows alone.
  - Copy: shareH, shareNote, since, stop, shareCode, codeLabel and eCode from the design; shareAsk and shareConfirm from MC8.
  - The stub's `sampleRecord()` has one share, and the stub answers preview, share and stop. `tests/e2e/care/sharing.spec.ts` covers the card, Stop sharing and W50, the sheet's errors, both steps with the facility, Filipino, 390 and 320 wide, and axe.
  - Checks: `npm test` passes 3961 and `npm run check` has 0 errors and 0 warnings. In `test:care`'s steps, 65 passed and one failed on its own expectation (a DELETE carries `{}`, as the API wrapper sends with every write); corrected, the sharing spec passes 7. The care build precaches 59 files of 61; the plain build is unchanged (`a5ae9c205264`).
  - **Proof at 2a578b3** (the scratch worktree): `dist/` byte-identical (0 diff lines, 269 files), the gate's and release check's output as the baseline, `npm test` 3961, and `npm run check` 0 errors and 0 warnings.

- **D11, QR codes and the scanner** (DQ1: `qr@0.7.2`):
  - **The vetting, as the lead set it:** `qr` is exact in the root `dependencies`, resolved with `--before=2026-11-09` and `--ignore-scripts`. It is from registry.npmjs.org, with an integrity hash, no install script and no dependencies; its exports are `.`, `./decode.js` and `./dom.js`. npm 10.9.9 also dropped every optional package's `libc` field in the lockfile, so the lockfile change was rebuilt by hand as the two `qr` entries only, and `npm ci --ignore-scripts` then installed from it without changing it. Both ran through the guard.
  - **`npm audit`:** one moderate finding, in astro 7.4.5 (GHSA-r3h5-4585-7x3w, the image endpoint of `@astrojs/node`). It was there before `qr`, and this static site doesn't use `@astrojs/node`. Upgrading astro would change the public `dist/`, so it is left for the lead.
  - **My QR code** (MC:278-284): Show my QR code in the sharing card posts `/care/patient-code` and shows qrTitle, the QR (one SVG path set as an attribute, with qrAria), the code, qrNote, W51's line (`codeOnce`, MC8) and Close. While the sheet is open, a new code comes a minute before the old one expires (DB8); closing stops that. A code that won't come shows W52 (`eMark`). The encoder loads when the sheet opens; if it doesn't load, the code shows as text.
  - **The QR holds the code as shown** (`TBPH-XXXX-XXXX`, P:834). `src/lib/care/qr.ts` asks the library for a border of 1 and slices it off, as its own source advises; the viewBox adds the design's 3-module quiet zone. `tests/unit/care-qr.test.ts` decodes the drawn matrix back with the same library.
  - **Scan their code** (`Scanner.tsx`): the tap on the tab starts the rear camera (P:839). Frames are read on the phone with the browser's `BarcodeDetector`, or the library's own when it has none, loaded then. Only exactly `TBPH-XXXX-XXXX` counts (`src/lib/care/code.ts`, tied to the Worker's alphabet and length by `care-code.test.ts`). Anything else shows W53 (`eNotCode`) and keeps the camera on. Ours stops the camera and redeems at once. The camera stops when the other tab is picked or the sheet closes; a refused or missing camera shows W54 (`eCamera`), and the typed field is always there.
  - **No QR on the worker's card** (DB33, the lead): patients can't scan in My care.
  - **Headers:** `/care/patients` already allows the camera in a care build (`camera=(self)`), and every other page keeps `camera=()`.
  - The care test project runs Chromium with a fake, allowed camera. Its picture has no QR, so the tests read codes through a stand-in `BarcodeDetector`; real scanning is for phones (8.6). `depth.test.ts` now allows the QR's card shadow on its own white fill (theme.css:868).
  - **Budgets:** `check-budgets` counts dynamic imports as well (only Leaflet's chunk is left out), so the lazy encoder and decoder count: the heaviest page is now `/fil/care/patients` at 50.9 KB gzipped of 60. The care build precaches 60 files of 61: Vite's `preload-helper` chunk is now shared by public pages and the care islands' dynamic imports, so it is precached. One entry of headroom is left; if a later change needs it, care-only manual chunks are the way (public `dist/` must not change).
  - Checks: `npm test` passes 3983, `npm run check` has 0 errors and 0 warnings, and `test:care`'s steps pass 72. The plain build is unchanged with `qr` installed (`a5ae9c205264`). Found and fixed on the way: the library refuses `border: 0`, and two comments that named the forbidden HTML property failed `care-hygiene.test.ts`.
  - **Proof at ec5e128** (the scratch worktree): `npm ci --ignore-scripts` from the new lockfile; the 9e48e7c baseline rebuilt on those `node_modules` is byte-identical to the old one; D11's `dist/` is byte-identical to both (0 diff lines, 269 files); the gate's and release check's output as the baseline; `npm test` 3983 and `npm run check` 0 errors and 0 warnings.

- **D12, browser tests across the pages:**
  - Most of the plan's list landed with D7 to D11, each slice tested on its own: the stub's writes, `/worker`, the redeem, preview, share, stop and the patient code; T9's markup shown as text; the QR sheet; goDoctor and the worker's log-in redirect; the fake camera and "asked only after the tap".
  - `patients.spec.ts` gains: keyboard alone, end to end (a chip, a pick, a check-in saved, Escape closing a sheet; P:1111); the banner in W36's state too; after a log-out on another page, Back shows no record (T12); and with the service worker on, nothing on the device but `tbph-lang` and no `/api` answer or care page in Cache Storage (T11).
  - `tests/e2e/care/no-rule.spec.ts` (P:640, narrowed by B17): a care build's scripts have no `needsCheckIn`, no `FLAGGED` and no flagged-items list.
  - **Found and fixed:** the keyboard test caught `FormSheet` taking focus to its title one frame after opening, which pulled focus out of a field a fast Tab had already reached, mid-word. The title now takes focus only if focus isn't already in the sheet. My care's sheets share the fix.
  - **Seen once, cause not established:** in one run of the worker's log-in redirect test (D7's redirect from the account page to My patients), Chromium reported "Transition was aborted because of invalid state. ViewTransition opt-in disabled" as an uncaught error. The site's pages opt into cross-document view transitions in the public `global.css`; whether that, the redirect, or something else set it off wasn't shown. The test passed in every other run, three in a row on purpose. Nothing was changed for it; left for the lead.
  - Checks: `npm test` passes 3983, `npm run check` has 0 errors and 0 warnings, the Worker's `tsc` passes, and `test:care`'s steps pass 76. The care build precaches 60 files of 61; the plain build is unchanged (`a5ae9c205264`).
  - **Proof at 550fde5** (the scratch worktree): `dist/` byte-identical (0 diff lines, 269 files), the gate's and release check's output as the baseline, `npm test` 3983, and `npm run check` 0 errors and 0 warnings.

- **D13, records and the handover:** MY-CARE-PLAN gains phase D as built (3.2, 4.5, 5.2 to 5.5, 6.3, 8.3) and three open points (13.34 to 13.36); 13.33's count is now 60. RUNBOOK 4 gains My patients' local review and `test:care`'s three steps; RUNBOOK 6 gains the restore's `share_revoked` step and says `care-reapply.mjs` is still planned. The two sections below close phase D.

- **After D13, a closing review found two faults in D11's QR sheet, both fixed in the next commit:**
  - **A code could keep coming with the sheet shut.** The renewal checked the sheet counter, which closing doesn't change, so a code that landed after a close armed a new timer: a live one-time code about every 9 minutes, unseen. It now checks that the same QR sheet is still open after every wait, and a test delays the code past a close.
  - **The phone's clock set the renewal.** It compared the phone's clock with the server's `expires_at`, so a fast clock would ask every 5 seconds and a slow one would show a dead code. A new code now comes 9 minutes after each one arrives (the 10-minute life, `CODE_LIFE_MS`, tied to the Worker's `PATIENT_CODE_LIFE` by `care-code.test.ts`, less a minute). The tests drive the page's clock.
  - Checks: `npm test` passes 3984, `npm run check` has 0 errors and 0 warnings, and `test:care`'s steps pass 77. The new close test wasn't run against the old code; by its steps, the old code would arm a timer after the late answer and ask again when the clock moves.

**Next:**
- The phase D report to the lead: every slice committed, the scrub's `git grep`, the open items below.
- When My care is ready (not yet), merge main into build/18-my-care, as a merge and never a rebase. In decisions.md, keep main's R5, V36 and V37 and put MC1 to MC8 above them.
- Remove the scratch worktree with `git worktree remove` once no more proofs need it.

## State at the end of phase D (JR)

**Each slice, its commit and its proof.** Public proof means the scratch worktree's public build with `TBPH_CARE` unset is byte-identical to 9e48e7c's (269 files) and the gate prints as at the baseline; the release check stops on its 2 open items, as there.

| Slice | Commit | Proof |
|---|---|---|
| D0, the sheet head (care-3) | 90e5133 | public proof; `test:care` |
| D1, the rule | 150967e | Worker `tsc`; `npm test` 3612 |
| D2, 0006 and the sharing data layer | e707ad8 | Worker `tsc`; `npm test` 3623 |
| D3, `SHARED` | 5a7ed0e | Worker `tsc`; `npm test` 3626; API 51, T10 clean |
| D4, the patient's sharing routes | d555019 | Worker `tsc`; `npm test` 3633; API 55, T10 clean |
| D5, the worker's list, record and redeem | a63b853 | Worker `tsc`; `npm test` 3641; API 56, T10 clean |
| D6, the worker's writes and the access matrix | d7d6782 | Worker `tsc`; `npm test` 3651; API 60, T10 clean |
| D7, My patients' page and the ways in | 83e5da6 | public proof; fresh `npm test` 3922 and `check`; `test:care` 42 |
| D8, the list and the record | 12312ff | public proof; fresh `npm test` 3928 and `check`; `test:care` 50 |
| D9, the sheets and the typed redeem | 30c8fb5 | public proof; fresh `npm test` 3931 and `check`; `test:care` 59 in the main folder, on the commit's code but one reworded comment |
| D10, the sharing card and the code sheet | 2a578b3 | public proof; fresh `npm test` 3961 and `check`; `test:care` 65 passed and 1 failed on its own expectation, then the corrected sharing spec 7 |
| D11, QR codes and the scanner | ec5e128 | the vetting; public proof against a rebuilt baseline; fresh `npm ci`, `npm test` 3983 and `check`; `test:care` 72 |
| D12, browser tests across the pages | 550fde5 | public proof; fresh `npm test` 3983 and `check`; Worker `tsc`; `test:care` 76 |
| D13, records and the handover | 6394c7f | public proof; fresh `npm test` 3983 and `check` |
| D11's QR renewal, fixed after the closing review | a34e623 | public proof; fresh `npm test` 3984 (the guard stopped `check` there, so it ran at the next commit, which changes only this file); `test:care` 77 |
| This table's last line | the commit after a34e623 | public proof; fresh `npm test` and `check`: in the phase D report |

**W items still open, by slice** (each has a meanwhile line in place; nothing is blocked):
- D7: W39, the care offline page's "your record" wording, for the later list (the lead).
- D9: **W60**, the worker's own code failing to load (meanwhile W30's line); **W61**, a note's next visit before today (meanwhile `eSave`; the field's `min` is today). Both new in phase D.
- D10: W47, telling the patient before sharing what a health worker will see (T23); an owner slot for production, with the DPO. Step 2 ships without it.
- D11 and later: W55 to W58, the controls for replacing a worker's code, a worker ending a share, a worker's medicines, and a check-in's time; API only this week, as the lead decided.

**DQ1 and DQ2:**
- DQ1: `qr@0.7.2`, vetted (D11). `npm audit` reports one moderate finding in astro 7.4.5 (GHSA-r3h5-4585-7x3w, `@astrojs/node`'s image endpoint), there before `qr`; this static site doesn't use `@astrojs/node`. An astro upgrade would change the public `dist/`, so it is the lead's call.
- DQ2: two steps in one sheet (D10), with W46's words (MC8).

**For the consulting doctor (report only; MY-CARE-PLAN 12):** the rule and its windows stay as the prototype has them, marked [REVIEW]:
- C1, the flagged complaints (yellow eyes or skin, blurred vision);
- C4, the rule as a whole;
- C8, "the last seven days" (`RULE_DAYS`);
- C10, the three days a flag counts (`FLAG_DAYS`);
- C11, a flag raised again after a check-in;
- C12, the rule's stages: `open` is worked out at every stage, while the status stays `new` or `done` by stage (DB16);
- C13, a missed dose as a missed day;
- C18, a check-in's time (W58);
- C19, a patient's own "Treatment completed".

**For the owner (V36's items, still theirs, asked when they block):** any Cloudflare resource and any push; an SMS or email provider (production only); Workers Paid (N8); which Cloudflare account (N11); the DPO (decision 5); the handover (decision 9). Phase D needed none of them.

**Watch:**
- The care build precaches 60 files of 61 (Vite's `preload-helper` chunk, shared since D11). A release with Check and My care together is over the budget (plan point 13.33).
- MY-CARE-PLAN 13.34 to 13.36 are new open points: workers' codes in plain text, workers' medicine routes against version 1's scope, and the list's audit row.

## Picking My care up again (JR)

1. **Node 22.23.4 first on PATH:** `export PATH=$HOME/.nvm/versions/node/v22.23.4/bin:$PATH` (the Worker's tests and `astro check` need it).
2. **Installs:** `npm ci --ignore-scripts` at the root (the lockfile has `qr` since D11), then `( cd worker && npm ci --ignore-scripts )`.
3. **Checks, one guarded job at a time** (`GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh …`):
   - `npm test` and `npm run check`;
   - the Worker: `npx tsc -p worker/tsconfig.json` (it needs `worker/`'s install), and the API suite, `bash tests/api/run.sh`;
   - `npm run test:care`, or its three steps one by one when the guard stops it (RUNBOOK 4).
4. **The public proof,** in a separate worktree of this branch: build 9e48e7c and the commit with `env -u TBPH_CARE SITE_URL=https://tb-ph.pages.dev TBPH_PRODUCTION=true TBPH_CHECK=false npm run build:sample`, in the same folder and with the same `node_modules`, then `diff -r` the two `dist/` and compare `npm run launch-check` and `npm run release-check` (stripping colour codes and `> ` lines).
5. **The scratch worktree** from these phases is under the session's scratch folder (`git worktree list` shows it). Remove it with `git worktree remove <path>` once no proof needs it.
6. **The merge from main,** when My care is ready: a merge, never a rebase. In `docs/decisions.md`, keep main's R5, V36 and V37, with MC1 onward above them.
7. **Not done here, and not to be done without the owner:** any push, any Cloudflare resource, `wrangler login`, an SMS or email service.

## State at the end of phase E (the lead)

**Built** on `build/18-my-care-e`, cut from 21e6f25, slice by slice: `_handoff/MY-CARE-PHASE-E-PLAN.md`, section 2, has each commit and its proof. `build/18-my-care` is still 21e6f25, the base, so it can take phase E by fast-forward.

**Proof at 8b66ef5** (24 Nov, 01:15 by `date`):
- care unit tests 209 and the full unit suite (4010 at E5);
- `check` 0 errors and 0 warnings;
- the API suite 64, with T10's log scan clean;
- `privacy.spec.ts` 6 of 6.

`care.spec.ts`, `no-rule.spec.ts`, `qr.spec.ts` and `sharing.spec.ts` pass, and so does `patients.spec.ts` but one test. The guard stops a whole `test:care` run on memory, so the files ran one by one. The public proof is in the phase E report.

**Found, not phase E's:** `patients.spec.ts:481` (keyboard alone, Escape closing a sheet) fails about half the time under load. It presses Escape as the sheet appears, before FormSheet moves focus into it, so the key never reaches the sheet. A fix would listen for Escape at the document while a sheet is open. FormSheet is shared, so the fix needs its own pass. *Fixed in F0; the cause was a frame's delay, not focus: see "Phase F, part 1 (the lead)" below.*

**Open, for the owner and the DPO** (MY-CARE-PLAN 13.37 to 13.40; the phase E plan, sections 4 and 5):
- the privacy notice's text (W33);
- the DPO's contact;
- the retention periods, which are placeholders: production refuses to run until they're set;
- EQ2, telling a patient before an unused account goes;
- a deleted health worker's shares;
- the Filipino review of MC9.

**Not verified:**
- a real D1 (only the local one);
- the daily cron on Cloudflare (no alpha config yet, RUNBOOK 9.1);
- the download on a phone.

## Phase F, part 1 (the lead)

**Built** on `build/18-my-care-e`, after 79b7521 (24 Nov, 04:25 by `date`):
- **F0 (0b0afa8): sheets listen for Escape from the first frame.**
  - The cause: FormSheet set up its Escape listener, the Back gesture's watcher, the inert page and the scroll lock in a passive effect, which Preact 11 runs after the next paint. An Escape in that frame was lost, wherever focus was.
  - The fix: that setup is now a layout effect, in the same task as the render. The slide-in and the title's focus still wait a frame, and a sheet already closing neither slides in nor takes focus.
  - The proof: a new test in `care.spec.ts` presses Escape right after Enter. Before the fix, it failed 7 runs in 8 and `patients.spec.ts:481` 2 in 8. After it, both passed 20 runs in 20, and the six care files passed one by one (84 tests).
- **F1 (b232458): a unit check that failed from E6 on passes again.**
  - `care-pages.test.ts` reads every source file for `/lib/care/`, to keep My care's code out of the public site.
  - E6 wrote that path into W65's note in `src/content/account.ts`. The note now names `INACTIVE_MONTHS`; the English and Filipino lines are unchanged.
  - E8's proof had the full unit suite from E5 only, so it missed this. The full suite now passes in three one-worker batches: 209, 353 and 3489 tests.
- **F2 (this commit): `_handoff/MY-CARE-PHASE-F-PLAN.md`,** the list of what runs locally before the Cloudflare setup, and what waits.

**Proof at b232458:**
- `check`: 0 errors, 0 warnings;
- the full unit suite: 4051;
- the care browser files, one by one: 84;
- the public site built with production's switches: byte-identical to 9e48e7c's build (269 files).

**Found, for the public site:** the Filters sheet (`BottomSheet` in `src/ui/controls.tsx`) sets up its Escape listener the same way, a frame late. It's public code, so its fix waits for the next public release, with the owner's OK.

## Phase F, part 2 (the lead and JR)

The gaps and drills in `_handoff/MY-CARE-PHASE-F-PLAN.md` (1.2, 1.3), split between two branches:
- **The lead, on `build/18-my-care-e`:** G1, G2, G3, G7, G8 and D2.
- **JR, on `build/18-my-care-f-api`, cut from 2801632:** G4, G5, G6 and D1. The lead merges it in before the final proof.

Each gap's proof is in its row of the plan's tables.

**Committed so far (the lead):**
- **G3 (dc3ce5f): request privacy on every care test.**
  - `tests/e2e/care/fixtures.ts` watches every request and every address the care pages use, history changes included. A request to another origin is stopped before it leaves the machine.
  - The six care spec files import it in place of `../fixtures.ts`.
- **G7 (58d2104): each threat and its tests.**
  - `docs/MY-CARE-THREAT-TESTS.md` has one line per threat in MY-CARE-PLAN 7.4.
  - `tests/unit/care/threats.test.ts` holds it to the plan, and fails if a cited test is gone.
  - Found: nothing audits the Worker's own packages (T22).
- **D2 (5a3d3a7): the breach drill, on paper.** RUNBOOK 7 now says:
  - how to contain one account without a deploy;
  - the fast way to the kill switch;
  - what a leaked token needs;
  - two queries for assessing.

  Section 11 lists the contacts still open.
- **G1 and G2 (141d177): the care tests on WebKit and on phones.**
  - New projects: `care-webkit`, `care-iphone` and `care-pixel`. `npm run test:care -- --project=…` runs any of them. On the 8 GB Mac, run WebKit's two big files in their describe groups (`file:line`).
  - The fix: `FormSheet` notes the control pressed. Safari and iOS don't focus a clicked button, so a sheet had given focus back to the wrong place.
- **G8 (d6584cd): worst-case data on a 320px phone.** The fixes, in My care's own CSS and markup:
  - a record's entry is one column no wider than its card;
  - a list row's status takes at most 45% of the row, and wraps;
  - names in the greeting, the account page and a question's line wrap anywhere.

**Committed (JR, cherry-picked onto this branch):**
- G4 (dd48dfa): rows read by the patient list;
- G5 (c8e48d8): the D1 round trip;
- G6 (c3a6753): the retention job on a running Worker;
- D1 (fb5b98f): the restore drill and RUNBOOK 6.

Their tests are in `tests/api/`, and `bash tests/api/run.sh` runs them all.

**Public-site findings, for its next release (never on this branch):**
- the Filters sheet's Escape listener, a frame late (part 1);
- offline, WebKit asks the service worker for a manifest it hasn't saved;
- Chromium now and then throws an uncaught error when it skips a page transition on a quick navigation. `tests/e2e/fixtures.ts` ignores that one message.

**Proof at 23d4e11** (24 Nov, 23:16 to 23:18 by `date`):
- unit: 4,054, in three one-worker batches (212, 353 and 3,489);
- `check`: 0 errors and 0 warnings; the Worker's `tsc` clean;
- API: 70, plus the retention job's 6 (local settings) and 3 (production's), with both PIN costs, and T10 clean;
- G4's figures: 3,376 rows read at 50 patients and 13,511 at 200;
- the public site built with production's switches: byte-identical to 9e48e7c's build (269 files);
- `launch-check --release` refuses the care build, with `[care]`.

**The care browser tests,** on this code:
- Chromium: 88, and `care.spec.ts` passed 5 runs in a row;
- WebKit: 83 pass and 5 skip, each saying why. Its two big files run in their describe groups;
- iPhone and Pixel: 10 each.

JR's commits touch none of `src/`, `tests/e2e/` or the Playwright config.

**Not run:** the public site's own browser suites (L5). No public file changed (the build above is identical), and the one public test change is a single ignored browser error.

The commit after 23d4e11 changes only two comments and these notes.

**Open for the owner:** the alpha on Cloudflare (8.5, 9.1's cron), real phones (8.6), and the people in section 4 of the phase F plan.
