# TB PH My care: runbook

How to run My care's alpha, and later production: set up, deploy, rotate secrets, restore a backup, handle a breach.

**Status: a first draft, written in phase A (18 November 2026).** None of it exists yet: no Worker, no database, no secrets, no tokens. **Nothing in this file is run before the owner approves `docs/MY-CARE-PLAN.md` and answers decisions 1 to 6** (V28).
- Every command here is run by the owner, on the Mac, from a fresh clone, never by the builder or lead sessions.
- Script names under `scripts/` and file names under `deploy/` are planned names from phase B. Section 11 lists what is still to fill in.

The public site (https://tb-ph.pages.dev) is **not** covered here. Its releases stay as `docs/HANDOVER.md` describes, built with My care off (`TBPH_CARE` unset or `false`).

## 1. Rules that apply to every step

- **No real patient data in the alpha, ever.** Made-up names, made-up phone numbers, made-up records. If real data turns up, follow section 9.
- **Timestamps come from `date`,** never an estimate, in every log and record you keep.
- **Heavy commands go through the guard:** `GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh …`. That covers builds and browser tests. Wrangler lines don't, because a prompt inside the guard would hold the shared lock.
- **Wrangler lines use HANDOVER's one form:** a subshell that reads one token from the Keychain for that command only, pins the account, clears other Cloudflare credentials and turns off Wrangler's usage data. My care uses **its own token and Keychain item**, never the Pages release token:
  ```
  ( T=$(security find-generic-password -s tbhealth-care-alpha -w) && [ -n "$T" ] && CLOUDFLARE_API_TOKEN="$T" CLOUDFLARE_ACCOUNT_ID=<account-id> WRANGLER_SEND_METRICS=false WRANGLER_SEND_ERROR_REPORTS=false env -u CLOUDFLARE_API_KEY -u CLOUDFLARE_EMAIL -u CLOUDFLARE_API_BASE_URL -u CF_API_TOKEN -u CF_API_KEY -u CF_EMAIL -u CF_ACCOUNT_ID -u CF_API_BASE_URL npx wrangler@4.151.3 <command> )
  ```
  Below, `W <command>` is short for that whole line. Type the full line each time.
- **Ids stay out of the repository.** The account ID and the D1 database ID are kept outside it, as HANDOVER keeps the account ID. `scripts/care-config.mjs` fills them into an ignored `deploy/wrangler.<env>.jsonc` from `CLOUDFLARE_ACCOUNT_ID` and `TBPH_D1_ID` before a deploy.
- **Secrets are never typed into a command line or a file in the repo.** They are piped into `wrangler secret put`, or pasted at its prompt.

## 2. Resources and secrets

### 2.1 The alpha (the owner's TB Health Cloudflare account)

| What | Name | Notes |
|---|---|---|
| Worker | `tbph-care-alpha` | Serves the site built with `TBPH_CARE=true` and runs `/api/*` |
| Address | `https://tbph-care-alpha.<account-subdomain>.workers.dev` | Public if known: share with testers only |
| D1 database | `tbph-care-alpha` | Free plan; Time Travel 7 days |
| API token | Keychain item `tbhealth-care-alpha` | TB Health account only. Account · Workers Scripts · Edit, Account · D1 · Edit, and Account · Account Settings · Read, as the dashboard's custom-token form names them (unverified) |
| Cron | One daily job, `0 18 * * *` | The retention job (9.1). The planned wipe isn't built (section 9) |

| Secret | What it does | If lost |
|---|---|---|
| `BETTER_AUTH_SECRET` | Signs sessions (the name the library reads) | Set a new one: everyone is signed out |
| `PIN_PEPPER` | Mixed into every PIN hash; never in D1 | Every PIN stops working: everyone resets by code. In the alpha a code can't reset a PIN (decision MC12), so every tester is erased and signs up again (section 9) |
| `CODE_HMAC_KEY` | Keys invitation, sharing and SMS codes, and the phone numbers the lockout and the code caps count by | Open invitations and codes stop working: issue new ones. Every lock, T24 count and code cap starts again |
| `ALPHA_TEST_CODE` | The fixed 6-digit code that stands in for SMS, for allow-listed numbers only | Set a new one and tell testers |

| Variable (in the template, not secret) | Alpha value |
|---|---|
| `ENVIRONMENT` | `alpha` |
| `SITE_ORIGIN` | the `workers.dev` address |
| `CARE_API` | `on`; `off` is the kill switch (section 7) |
| `PIN_COST` | `alpha`: the PIN hash's lower scrypt cost (MY-CARE-PLAN T2) |

### 2.2 Production (Amazing Labs' account, at the handover)

The same shape, created fresh: Worker, D1 database (Workers Paid, Time Travel 30 days), a new token in a new Keychain item, new secrets.
- `ENVIRONMENT=production`, and no `ALPHA_TEST_CODE`: the Worker refuses to start with one.
- `PIN_COST=library`, the account library's default cost, on Workers Paid: the Worker refuses to start with `alpha` (MY-CARE-PLAN T2).
- The final consent wording (W34, decision 5), under a notice version of its own: the Worker refuses to start while the version in force is a draft's, one starting `care-draft-` (`consent_draft` in the log; decisions MC6 and MC7). The version is `NOTICE_VERSION` in `worker/notice.ts` and in `src/lib/care/signup.ts`, which a test holds equal. The final version never starts with `care-draft-`.
- SMS and Turnstile secrets are added after decision 1 and question N3, with names that depend on the provider.

### 2.3 Who holds access

| Access | Alpha | Production |
|---|---|---|
| Cloudflare account (can read every record in D1) | The owner | To fill in (decision 9) |
| GitHub repository | The owner | Amazing Labs, after the transfer |
| The Mac's Keychain items | The owner's Mac user | To fill in |
| App admin account | The owner | To fill in (decision 2) |
| DPO and incident lead | The owner (alpha only, no real data) | To fill in (decision 5) |

Review this table whenever someone joins or leaves, and at the handover.

## 3. Setting up the alpha (once)

Only after the owner's approval, and after the code is on a reviewed branch.

**Every line here runs in the owner's own Terminal,** never through a Claude session. The lines handle the token, the secrets and the admin's PIN, and a session keeps what a command prints in its transcript. Each step that touches Cloudflare also waits for the owner's yes (section 1).

1. **Create the token** in the Cloudflare dashboard, as HANDOVER's setup step 2 does for Pages:
   - permissions: Workers Scripts and D1, to edit, and Account Settings, read-only, so that step 3's `whoami` can name the account (section 2.1);
   - Account Resources: the TB Health account only.

   If a later step answers `Authentication error [code: 10000]`, the token lacks a permission. Edit the token in the dashboard and add it. The token's value doesn't change, so nothing earlier needs redoing.
2. **Store it in the Keychain,** in this order, because copying the line replaces the token on the clipboard:
   1. Copy this line, run it, and wait for `password data for new item:`:
      ```
      security add-generic-password -U -a "$USER" -s tbhealth-care-alpha -w
      ```
   2. Only then copy the token, and paste it at both prompts. Nothing shows as you paste.
   3. Copy something else, so the token leaves the clipboard.

   **Check it:** this prints only the token's length. A `0`, or "could not be found", means nothing was stored: run the step again, since `-U` replaces the item.
   ```
   security find-generic-password -s tbhealth-care-alpha -w </dev/null | tr -d '\n' | wc -c
   ```
3. **Check the account:** `W whoami`. Stop unless it names the TB Health account. Keep the account ID it prints outside the repo. If it prints nothing at all, the Keychain holds an empty token: `[ -n "$T" ]` stops the line without a word. Check it as in step 2.
4. **Read the account's workers.dev subdomain** in the dashboard, under Workers & Pages. Choose one there if there is none (unverified where the dashboard shows it).
   - The alpha's address is `https://tbph-care-alpha.<account-subdomain>.workers.dev`.
   - The build, the config and the steps below all need it.
5. **Create the database,** near the Philippines: `W d1 create tbph-care-alpha --location apac`.
   - The subcommand and `--location` are in Wrangler 4.151.3's help (checked 25 Nov 2026).
   - Keep the printed database ID with the account ID, outside the repo.
6. **A fresh clone of the reviewed branch**, as HANDOVER's "Each release" step 1, in a new dated folder. Stop unless the commit it prints is the one the lead named. Then install the Worker's own package as well: `( cd worker && npm ci --ignore-scripts )`. The site's `npm ci` doesn't install it, and the public release lines never need it. The Worker's type check (`npx tsc -p worker/tsconfig.json`) and its API tests (`tests/api/run.sh`) need it too.
7. **Write the config** with `scripts/care-config.mjs`. In the config:
   - the Worker runs only for `/api/*`;
   - the pages and files come from `dist/`, with its `_headers`;
   - the alpha's settings and the retention job's daily cron are set;
   - Workers Logs are off;
   - the public auth routes take 60 requests a minute per connecting address, an IPv6 address counting by its /64 (`AUTH_LIMIT`; review TB-R4, decision MC11; G1-2).

   The limit needs nothing in the dashboard: the deploy creates it. The free plan accepts it: the alpha's deploy of 5d30ac7 on 30 November 2026 included it. If the limiter itself fails, requests go on under the per-number limits (MY-CARE-PLAN 5.4), and while Workers Logs are off nothing shows it.

   It goes in `deploy/`, which git ignores, because it holds the two IDs:
   ```
   CLOUDFLARE_ACCOUNT_ID=<account-id> TBPH_D1_ID=<d1-id> TBPH_ALPHA_ORIGIN=https://tbph-care-alpha.<account-subdomain>.workers.dev node scripts/care-config.mjs alpha
   ```
8. **Apply the migrations:**
   ```
   W d1 migrations apply tbph-care-alpha --remote --config deploy/wrangler.alpha.jsonc
   ```
   The `--remote` flag is how Wrangler targets the real database rather than a local copy (unverified against the D1 migrations page, which doesn't show it).
9. **Build and deploy:** section 4, steps 2 and 3. The pages show at once. Until step 11 sets the secrets, the Worker answers every `/api` request with 503, because it refuses to run without them (T18).
10. **The test code goes into a Keychain item only the owner reads.** Testers need it, and so does the admin's log-in after a lockout (step 12), so it isn't piped away unseen:
    ```
    C=$(python3 -I -c "import secrets; print(f'{secrets.randbelow(10**6):06d}')") && security add-generic-password -a "$USER" -s tbhealth-care-alpha-test-code -w "$C"; unset C
    ```
    To read it later, run `security find-generic-password -s tbhealth-care-alpha-test-code -w`, in the owner's own Terminal only.
11. **Set the secrets,** each generated and piped so no one sees it:
    ```
    ( T=$(security find-generic-password -s tbhealth-care-alpha -w) && [ -n "$T" ] && openssl rand -base64 32 | CLOUDFLARE_API_TOKEN="$T" CLOUDFLARE_ACCOUNT_ID=<account-id> WRANGLER_SEND_METRICS=false WRANGLER_SEND_ERROR_REPORTS=false env -u CLOUDFLARE_API_KEY -u CLOUDFLARE_EMAIL -u CLOUDFLARE_API_BASE_URL -u CF_API_TOKEN -u CF_API_KEY -u CF_EMAIL -u CF_ACCOUNT_ID -u CF_API_BASE_URL npx wrangler@4.151.3 secret put PIN_PEPPER --config deploy/wrangler.alpha.jsonc )
    ```
    - Repeat for `BETTER_AUTH_SECRET` and `CODE_HMAC_KEY`.
    - For `ALPHA_TEST_CODE`, pipe the Keychain item from step 10 instead of `openssl rand`: `security find-generic-password -s tbhealth-care-alpha-test-code -w | …`.
    - **Check the API answers:** `curl -sS -D - -o /dev/null https://tbph-care-alpha.<account-subdomain>.workers.dev/api/v1/health` shows 200, `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`, and no `Access-Control-Allow-Origin`.
    - In production, also keep a copy of `PIN_PEPPER` in Amazing Labs' password manager, because losing it locks everyone out.
12. **Create the admin account** (the owner, with a made-up number), then set its PIN straight away.
    ```
    node scripts/care-seed-admin.mjs --phone <made-up number> --name "<display name>" --env alpha > ~/care-seed.sql
    W d1 execute tbph-care-alpha --remote --file=$HOME/care-seed.sql --config deploy/wrangler.alpha.jsonc
    node scripts/care-admin.mjs https://tbph-care-alpha.<account-subdomain>.workers.dev <made-up number> first-pin
    ```
    - **The seed prints a one-time setup secret** to the screen, never into `care-seed.sql`, and puts only its SHA-256 in the file. It lasts an hour and works once. Type it at `first-pin`; never save or send it.
    - **Only that secret sets an admin's PIN.** A code never does (review TB-R3): the test code is shared, and anyone can ask for codes to the admin's number.
    - **`care-admin.mjs`** asks for the setup secret and the new PIN, without echo. There's no admin page yet: this script stands in for it, through the API, so each task is audited as the admin's.
    - **`d1 execute`'s flags** are unverified against the remote database; the API tests and the local rehearsal run the same file with `--local`.
    - **To recover a lost admin PIN,** run the seed again for the same number. That ends the admin's sessions, removes the PIN and makes a new secret. Then set a new PIN with `first-pin`, as above.
    - **If `first-pin` answers `invalid_code`,** the secret is wrong, used, or more than an hour old: run the seed again for a new one.
    - **Each `care-admin.mjs` log-in** says how many wrong PINs were tried on the admin's number since the last log-in. If they weren't yours, someone is guessing: see section 7.
    - **After a third lockout,** a log-in needs a code as well (`code_needed`, T24). `care-admin.mjs` then asks for the test code and logs in with it, or you can log in once at `/care/account` with the PIN and the test code. Never re-seed for this: a re-seed is for a lost PIN only (review TB-R12).
    - **The seed refuses** a number that belongs to a patient or a health worker. The whole file then fails, and nothing changes.
    - Delete `~/care-seed.sql` afterwards (to the Trash).
13. **Add the testers' made-up numbers** to the allow-list, each with a label ("tester 3"), never a name:
    ```
    node scripts/care-admin.mjs <site> <admin number> allow <made-up number> "tester 3"
    ```
    **A tester who plays a health worker** needs three more steps:
    - `invite <made-up number> <facility id>`, which prints the invitation code to hand over in person;
    - once they've signed up, `workers`, to find their user ID;
    - `verify <user id> "<how it was checked>"`, with no numbers in that note. Write a date with its month in words, as "1 December 2026": five digits with only spaces, dots, dashes, slashes or brackets between them are refused (`has_number`; review TB-R20, decision MC15). It shows the worker's current name and facility, and verifies only if you type yes, under that name. If the worker renames in between, it refuses: check the new name, then run it again (review TB-R9).

    **To change the list later:**
    - `invitations` lists the invitations and their state;
    - `revoke <invitation id>` cancels one;
    - `disallow <made-up number>` takes a number off the allow-list. Off the list, a number gets no new codes or sign-ups, but an account it already has still logs in (section 9).
14. **The smoke pass, before any tester is told.** The alpha's settings (`ENVIRONMENT=alpha` over https) run end to end here for the first time.
    - With one tester's number, on a phone or the Mac's browser: sign up with the test code, see the record, log out, then log in again.
    - Stop and tell the lead if any step fails.
15. **Brief the testers in writing:**
    - made-up names and records only;
    - the test code;
    - that everyone has the same test code, so another tester could sign up first on a listed number that has no account yet. The code can't reset a PIN in the alpha (decision MC12), so once an account has its PIN, the code alone doesn't open it. The shared code is the owner's answer N2 (review TB-R2);
    - that a forgotten PIN can't be reset in the alpha: they tell the admin, who erases the account, and they sign up again (section 9);
    - the banner;
    - who to tell if something real was typed in: the owner, until someone is named (section 11).

## 4. Deploying the alpha (each time)

1. **A fresh clone** of the branch the lead names, in a new dated folder (HANDOVER "Each release", step 1), with the Worker's own package installed too: `( cd worker && npm ci --ignore-scripts )`. Then `W whoami`. Then write the config in the new folder, as section 3, step 7 does, because `deploy/` is git-ignored and a clone has none (review TB-R15):
   ```
   CLOUDFLARE_ACCOUNT_ID=<account-id> TBPH_D1_ID=<d1-id> TBPH_ALPHA_ORIGIN=https://tbph-care-alpha.<account-subdomain>.workers.dev node scripts/care-config.mjs alpha
   ```
2. **Build:**
   ```
   [ "$PWD" = "$D" ] && SITE_URL=https://tbph-care-alpha.<account-subdomain>.workers.dev TBPH_PRODUCTION= TBPH_CHECK=false TBPH_CARE=true GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh npm run build
   ```
3. **Migrations first, then the Worker.** Migrations only add; they never drop or rename what the running version uses.
   ```
   W d1 migrations apply tbph-care-alpha --remote --config deploy/wrangler.alpha.jsonc
   W deploy --config deploy/wrangler.alpha.jsonc
   ```
4. **Check:**
   - **The API's own headers:** `curl -sS -D - -o /dev/null <site>/api/v1/health` shows 200, `Cache-Control: no-store` and `nosniff`, and no CORS.
   - **The pages:** `npm run post-deploy-check -- <site>` compares every page with `dist/`. It was written for Pages and is unverified against a Worker's static assets. It takes 40 minutes or more, and prints nothing until it ends.
   - The care mode that MY-CARE-PLAN 2.6 plans isn't built.

   Stop and tell the lead about any finding.
5. **Rolling back** the code: `W rollback --config deploy/wrangler.alpha.jsonc` (unverified flags), or deploy the earlier commit. A migration isn't rolled back; the next release fixes forward. Right after any deploy or rollback across 64647bd, in either direction, end every session: `W d1 execute tbph-care-alpha --remote --config deploy/wrangler.alpha.jsonc --command 'DELETE FROM "session"'`. That commit renamed the session cookie to `__Host-` (review TB-R10), so the deploy logs everyone out anyway.
   - **Each release's way back** (no migration between them, and the session-cookie rename 64647bd is older than all three): V1.4.0 (191ec17, `docs/release-2026-12-09-my-care.md`) goes back to V1.2.0 by deploying 68d37f3, and V1.2.0 (68d37f3, `docs/release-2026-12-08-my-care.md`) goes back to batch 19 by deploying 70db2ff. Each is a deploy like any other, on the owner's yes.

**Reviewing My care locally, before a release** (no Cloudflare, no account, synthetic data only):
- The pages: `GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh bash -c '. ~/.nvm/nvm.sh && nvm use >/dev/null && npm run test:care'`. It builds the sample as the alpha does (`TBPH_CARE=true`, `TBPH_CHECK=false`, not production), runs the browser tests against synthetic API answers (`tests/e2e/care/api.ts`), then rebuilds the plain sample.
- The API: `( cd worker && npm ci --ignore-scripts )` once, then `GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh bash tests/api/run.sh` (the real Worker on a local D1).
- **The pages against the real Worker** (MY-CARE-PLAN 8.4), after the same `npm ci` in `worker/`: `GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh bash -c '. ~/.nvm/nvm.sh && nvm use >/dev/null && npm run test:care-real'`.
  - It makes the same care build, then starts the Worker on a fresh local D1 at `https://127.0.0.1:8793`, serving the pages and the API, with a certificate made for the run.
  - It puts made-up data in through the API, and runs `tests/e2e/care-real/flows.spec.ts` on Chromium: five flows, from sign-up to deleting the account, with no stub.
  - Then it checks the Worker's log for T10 and rebuilds the plain sample, after a failed test too, but not after a guard stop (below).
  - WebKit: add `-- --project=care-real-webkit`. On an 8 GB Mac, run it in two groups, `-g " [12]\. "` and then `-g " [345]\. "`. A group run alone puts in through the API the patient that the flows before it would have made.
  - Ports 8793 and 9242 must be free. Each run's local D1, log and certificate stay in `tests/e2e/care-real/.wrangler/runs/`, which git ignores.
- **My patients** (`/care/patients`, phase D) is in the same care build and the same `test:care` run: `tests/e2e/care/patients.spec.ts`, `sharing.spec.ts` and `qr.spec.ts`. The stub answers a health worker's list and records from made-up patients. The scanner runs on Chromium's fake camera, whose picture holds no QR, so the tests read codes through a stand-in detector; real scanning is checked on a phone (MY-CARE-PLAN 8.6).
- **When the guard stops `test:care`** (memory), run its three steps one by one, each through the guard: the care build (`TBPH_CARE=true TBPH_CHECK=false TBPH_PRODUCTION= SITE_URL=https://tbph-care-alpha.example.workers.dev npm run build:sample`), then `npx playwright test --project=care`, then `npm run build:sample`. Before the second step, make sure no `scripts/serve-dist.mjs` from a stopped run is still serving this folder: Playwright reuses a server it finds on its port.
- **When the guard stops `test:care-real`** (memory), it kills the whole run, the runner's last step included, so the plain sample isn't rebuilt and `dist/` keeps the care build. Run `GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh bash -c '. ~/.nvm/nvm.sh && nvm use >/dev/null && npm run build:sample'` before the plain projects or a `dist/` compare.

## 5. Rotating secrets

When:
- on a schedule (production: to fill in);
- when anyone with access leaves;
- at once after a suspected leak (section 7).

| Secret | How | What users notice |
|---|---|---|
| `BETTER_AUTH_SECRET` | `secret put` a new value | Everyone is signed out |
| `PIN_PEPPER` | **Not built yet.** Hashes carry their scrypt cost but no pepper version (`worker/pin.ts`), so a new `PIN_PEPPER` stops every PIN working: everyone resets by code. The planned rotation (a pepper version in each hash, `PIN_PEPPER_NEXT`, re-hashing at each log-in) is open point 31 in MY-CARE-PLAN | Today: every PIN stops working until reset. In the alpha no one can reset by code (decision MC12): each tester is erased and signs up again (section 9). An admin can't reset by code: run the seed again for the admin's number, then set a new PIN at once with `first-pin` and the new setup secret (3.12) |
| `CODE_HMAC_KEY` | `secret put` a new value | Open invitations and sharing codes stop working; issue new ones. Every lockout, T24 count, code cap and live SMS code is forgotten, so a rotation in an attack lifts its locks |
| `ALPHA_TEST_CODE` | `secret put` a new value | Testers need the new code |
| Cloudflare API token | Roll it in the dashboard, then `security add-generic-password -U -a "$USER" -s tbhealth-care-alpha -w` | Nothing |

After each: run `post-deploy-check`, and note what was rotated, when (from `date`) and by whom.

## 6. Backups and restoring

**What there is.**
- **D1 Time Travel** is always on and free: 7 days back on the free plan, 30 on Workers Paid.
- **A restore overwrites the database in place** and cancels running queries. It returns a bookmark that can undo it.
- Source: https://developers.cloudflare.com/d1/reference/time-travel/

**What there isn't.**
- No copies on personal machines. In production, an export (`wrangler d1 export`) is made only for a handover or a restore, encrypted, kept in Amazing Labs' storage, and deleted after use. An export blocks other database requests while it runs: https://developers.cloudflare.com/d1/best-practices/import-export-data/
- The alpha needs no backup: its data is made up.

**A restore brings back what people deleted after the restore point.** A drill on a local D1 restored without step 5 (phase F, D1). The deleted account could log in again, every old session worked, a reset PIN was the old one again, stopped shares and retracted entries came back, a suspended health worker saw their list again, and a revoked invitation signed someone up. So:
1. **Stop writes:** set `CARE_API=off` and deploy (section 7, step 1). The retention job doesn't run while the API is paused, and each night's run shows as failed (9.1).
2. **Note the time,** from `date`, and choose the restore point, in unix seconds. The database keeps milliseconds: below, `<ms>` is those seconds followed by `000`.
3. **Save the list of what has to be done again.** Before restoring, from the current database. Both lists hold ids and times only, no health data. The planned script is `scripts/care-reapply.mjs export <ms>`.
   - **The audit rows since the restore point,** for these actions: `account_deleted`, `consent_withdrawn`, `share_revoked`, `pin_reset`, `logout_all`, `worker_suspended` and `invite_revoked`.
     ```
     W d1 execute <db> --remote --json --command "SELECT id, at, actor_id, actor_role, patient_id, action, target FROM audit_log WHERE at > <ms> AND action IN ('account_deleted', 'consent_withdrawn', 'share_revoked', 'pin_reset', 'logout_all', 'worker_suspended', 'invite_revoked') ORDER BY at, id"
     ```
   - **Every retraction made since the restore point,** from the records' own times. A patient's own writes aren't audited (MY-CARE-PLAN 3.2; the lead, 23 Nov 2026), so their retractions are found here, not in `audit_log`.
     ```
     W d1 execute <db> --remote --json --command "SELECT 'consultations' AS kind, id, retracted_at, retracted_by FROM consultations WHERE retracted_at > <ms> UNION ALL SELECT 'results', id, retracted_at, retracted_by FROM results WHERE retracted_at > <ms> UNION ALL SELECT 'questions', id, retracted_at, NULL FROM questions WHERE retracted_at > <ms> ORDER BY retracted_at"
     ```
4. **Restore:**
   ```
   W d1 time-travel info <db> --timestamp=<unix-seconds>
   W d1 time-travel restore <db> --timestamp=<unix-seconds>
   ```
   `restore` with `--timestamp` or `--bookmark` is on Cloudflare's Time Travel page; `info` isn't (unverified). Keep the bookmark the restore prints, to undo it.
5. **Re-apply** the saved actions and retractions, oldest first, as one file of SQL: `W d1 execute <db> --remote --file=<file>`.
   - **`scripts/care-reapply.mjs` is still planned,** not built. Until it is, write the file by hand from the two lists. `d1 execute` takes no parameters, so each id goes in quoted (`'…'`) and each time as a number.
   - Each `UPDATE` below keeps its `IS NULL` guard. It changes no row when the row was made after the restore point (the restore removed it) or already had the change, so running the file twice is harmless.
   - **`account_deleted`:** take its user from the target, `user:{id}`, not from `actor_id`: the retention job's deletions have none. Its `consent_withdrawn` rows have the same time and go with it; they aren't a separate action. First delete the rows the number keys, while the user row still holds the number. Then delete the user: its row cascades to the rest (MY-CARE-PLAN T15).
     ```sql
     DELETE FROM "verification" WHERE "identifier" IN (SELECT "phoneNumber" FROM "user" WHERE id = '<id>' UNION ALL SELECT 'phone-number-otp-' || "phoneNumber" FROM "user" WHERE id = '<id>' UNION ALL SELECT 'phone-number-reset-' || "phoneNumber" FROM "user" WHERE id = '<id>');
     DELETE FROM invitations WHERE phone_e164 = (SELECT "phoneNumber" FROM "user" WHERE id = '<id>') OR used_by = '<id>';
     DELETE FROM "user" WHERE id = '<id>';
     ```
     Sign-in codes and guards are keyed by the number's HMAC, which can't be made by hand. A code runs out in 5 minutes. A guard row stays until the retention job deletes it (9.1).
   - **`share_revoked`** (phase D) names its share in its target, `shares:{id}`, whoever stopped it (the patient or the health worker). It stays stopped, so a health worker doesn't see a record the patient had stopped sharing:
     `UPDATE shares SET revoked_at = <at>, revoked_by = '<actor_id>' WHERE id = '<share id>' AND revoked_at IS NULL;`
   - **`pin_reset`:** the restore brought back the old PIN. Remove it, as `scripts/care-seed-admin.mjs` does, and the person sets a new one by code. A health worker's reset also ended their verification, so end it again:
     `DELETE FROM "account" WHERE "userId" = '<actor_id>' AND "providerId" = 'credential';`
     `UPDATE workers SET verified_by = NULL, verified_at = NULL, verification_note = NULL WHERE user_id = '<actor_id>';`
     For an admin, a code never sets a PIN (review TB-R3): run the seed again for their number, which makes a new setup secret, then `first-pin` (3.12).
   - **`logout_all`:** nothing more; every session goes at the end.
   - **`worker_suspended`:** the health worker is in the target, `workers:{id}`. A suspension leaves shares as they are.
     `UPDATE workers SET suspended_at = <at> WHERE user_id = '<id>' AND suspended_at IS NULL;`
   - **`invite_revoked`:** the invitation is in the target, `invitations:{id}`. An invitation left open still signs someone up.
     `UPDATE invitations SET revoked_at = <at> WHERE id = '<id>' AND used_at IS NULL AND revoked_at IS NULL;`
   - **Each retraction:** through the API, only an entry's author retracts it. A `retracted_by` that isn't the entry's author was done by hand (section 8): do that one again the same way.
     `UPDATE consultations SET retracted_at = <retracted_at>, retracted_by = author_id WHERE id = '<id>' AND retracted_at IS NULL;` (and the same for `results`)
     `UPDATE questions SET retracted_at = <retracted_at> WHERE id = '<id>' AND retracted_at IS NULL;`
     A visit's retract through the API also moves the patient's next visit when that visit set it (MY-CARE-PLAN 5.3), and this SQL doesn't. For each consultation re-retracted, check `patients.next_visit_on` and `next_visit_place` against its `next_visit_on` and `place`. If they match and `next_visit_place_id` is null, set them as the API would: to the newest other live visit's next date and place if that date is today or later, or else to null.
   - **Last, every session,** so everyone signs in again: `DELETE FROM "session";`
6. **Turn writes back on** (`CARE_API=on`).
7. **Tell users** that entries made after the restore point are gone, and that everyone signs in again. Anyone who reset their PIN after the restore point sets it again by code.
   - **What isn't re-applied is gone too:** accounts, shares, entries, answers and health workers' verifications made after the restore point. An admin verifies those health workers again.
   - **Write down what happened,** and keep the two lists with that note. The restore also removed the audit rows written after the restore point.

**Drill:** once on the alpha before production, and once on production's empty database at the handover. Rehearsed on a local D1 on 24 Nov 2026 with made-up data (phase F, D1). The restore was a copy of the database file. Steps 3 and 5 ran as written here, with `--local` in place of `--remote`: their `--remote` forms (`--json --command`, `--file`) are unverified (section 11).

## 7. Handling a breach

A breach is any time health or account data may have reached someone it shouldn't: a leaked token or secret, a wrong share, a bug that showed one patient's data to another, a lost Mac with a token, real data found in the alpha.

1. **Contain, at once.**
   - **One account** (a lost phone, a health worker who shouldn't have access). No deploy is needed:
     - a health worker: `node scripts/care-admin.mjs <site> <admin number> suspend <user id>` (`workers` lists the IDs). It ends their sessions at once and writes the audit row. There's no admin page yet. A suspension made with SQL works too, but it writes no `worker_suspended` row, so a restore (section 6) would lift it (review TB-R13);
     - a patient: they can end every session themselves with "Log out everywhere" on the account page, with their PIN (decision MC17; review TB-R13). If they can't, delete their sessions: `W d1 execute tbph-care-alpha --remote --config deploy/wrangler.alpha.jsonc --command "DELETE FROM session WHERE userId = '<user id>'"`. Ending sessions doesn't stop someone who knows the PIN. An alpha tester who must not come back comes off the allow-list with `disallow`, then their account goes with `erase` (section 9; review TB-R14).
   - **Everything:** set `CARE_API=off` and deploy. Every `/api` route then answers 503 except log-out, and the public pages are unaffected. The nightly retention run shows as failed until the API is back on (9.1).
     - **Fast way:** from the last alpha release folder, `W deploy --config deploy/wrangler.alpha.jsonc --var CARE_API:off`. Wrangler 4.151.3 has `deploy --var`; this is unverified against the alpha. So keep that folder until the next release: it holds made-up data only and no secrets.
     - **Without that folder,** a release (section 4, whose step 1 writes the config) comes first, and its build can wait for the guard's memory limit.
   - **A leaked token:**
     - revoke it in the Cloudflare dashboard;
     - check the account's audit log there for what it did since it leaked (unverified where the dashboard shows it);
     - it can edit D1, so treat D1 as leaked too (below).
   - Rotate the secrets that may be exposed (section 5).
   - If D1 may have leaked: session tokens are stored as they are in the cookie (MY-CARE-PLAN T3), so end every session, with `DELETE FROM session` through `W d1 execute … --remote`. If `BETTER_AUTH_SECRET` may have leaked with it, rotate that too (section 5).
2. **Start the incident log.** Keep it out of the repository if it names people. It holds, with times from `date`:
   - when it was noticed, by whom, and what was seen;
   - every step taken;
   - what data and whose, as ids;
   - the decision on notice, and who made it;
   - each notice sent.
3. **Assess:**
   - what data;
   - whose, and how many people;
   - since when;
   - whether it was actually taken.

   The audit log shows who viewed which record and when. Don't copy health data into the incident log; use ids. Two queries, ids and times only. `at` and `created_at` are milliseconds since 1970: `echo $(( $(date -j -f '%Y-%m-%d %H:%M' '<when>' +%s) * 1000 ))`.
   - What an account did since `<ms>`:
     ```
     W d1 execute tbph-care-alpha --remote --config deploy/wrangler.alpha.jsonc --command "SELECT at, action, patient_id, target FROM audit_log WHERE actor_id = '<user id>' AND at >= <ms> ORDER BY at"
     ```
   - Whose records a health worker could open:
     ```
     W d1 execute tbph-care-alpha --remote --config deploy/wrangler.alpha.jsonc --command "SELECT id, patient_id, created_at FROM shares WHERE worker_id = '<user id>' AND revoked_at IS NULL"
     ```
4. **Decide on notice, with the DPO** (production) or the owner (alpha).
   - RA 10173 section 20(f) requires prompt notice to the National Privacy Commission and to the people affected when sensitive personal information may have been taken and there is a real risk of serious harm: https://lawphil.net/statutes/repacts/ra2012/ra_10173_2012.html
   - The IRR and NPC Circular 16-03 are read as requiring notice within 72 hours of knowing (unverified: the NPC's pages refused automated fetch). Confirm with counsel:
     - https://privacy.gov.ph/wp-content/uploads/2023/06/IRR_RA-10173-as-amended.pdf
     - https://privacy.gov.ph/memorandum-circulars/npc-circular-16-03-personal-data-breach-management/
   - **Alpha:** with made-up data only, there is usually nothing to notify, but record it. If real data was entered, treat it as real.
5. **Notify**, if required: the Commission and each affected person. Say what happened, what data, what we did, and what they can do. Templates are still to write (section 11).
6. **Fix and review.** Fix the cause, add a test that would have caught it, turn the API back on, and write a short review for the lead to record.

## 8. Requests from users

- **In the app:** export, and deletion (which also withdraws consent). No one needs to act.
  - "Log out everywhere" is on the account page: it asks for the PIN and ends every session of the account, this one too (decision MC17; review TB-R13).
  - Correction is in the app (decision MC20): a patient removes their own visits, results and unanswered questions, with a confirmation, and enters them again; a health worker removes their own notes while the patient shares the record with them. A health worker's check-ins and answers, and a note once that sharing has stopped, still go to the DPO (below).
  - The account page's "Your data" section (phase E) has the download and the deletion. Both ask for the PIN again (the download since review TB-R17, decision MC14), and a wrong PIN counts toward the lockout. Patients and health workers have both; an admin downloads only (MY-CARE-PLAN 13.40).
  - What each export holds, and what a deletion keeps, are in `worker/db/export.ts` and `worker/db/erase.ts`.
- **By email to the DPO** (production; the address is still to fill in):
  - Confirm it's the account holder: they sign in, or receive a code on the account's number.
  - Then do what the app can't: for example, retract a check-in or an answer the patient disputes, after asking the health worker.
  - Answer within the time decision 5 sets. Log the request without health details.

## 9. Alpha housekeeping

- **Wipe:** not built. The daily cron runs only the retention job (9.1). A wipe job and `scripts/care-wipe.sql` are planned. Until then, the alpha's data goes when its database is deleted at the handover (below).
- **Real data found:**
  1. Delete it at once (the patient's account, with `erase` below, or the entry).
  2. Note it as an incident (section 7).
  3. Remind the tester of the brief.
  4. Check that no export or screenshot holds it.
- **Testers leaving:** ask them to delete their account in the app (Your data) first. Then, in this order:
  1. take their number off the allow-list: `node scripts/care-admin.mjs <site> <admin number> disallow <made-up number>`. Off the list, a number gets no new codes or sign-ups, but its account still logs in with its PIN;
  2. if the account is still there, erase it: `node scripts/care-admin.mjs <site> <admin number> erase <made-up number>`. The script shows the number and asks for a typed yes. The account goes as the tester's own deletion would take it, with the admin named in the audit rows; their sessions end and their PIN no longer logs in. An admin's account isn't erased this way (review TB-R14).
- **A tester forgets their PIN:** the alpha refuses a PIN reset by code for any account that has a PIN (decision MC12; review TB-R2). So:
  1. erase the account: `node scripts/care-admin.mjs <site> <admin number> erase <made-up number>`. Their record goes with it;
  2. add the number again: `node scripts/care-admin.mjs <site> <admin number> allow <made-up number> "tester 3"`. `erase` leaves the allow-list as it is, so this only matters if the number came off it;
  3. the tester signs up again, with the test code.
- **A tester's right code is refused:** check, in order:
  - their number is on the allow-list (`allow` adds it);
  - they asked for a code first: a code lasts 5 minutes and 3 tries, and each request makes a new one;
  - the caps (`SENDS` in `worker/codes.ts`, T19): a number gets 3 sign-up or reset codes an hour and 5 a day, and 3 log-in codes an hour. All numbers together get `SENDS.daily` sign-up and reset codes a day. Log-in codes are outside that daily cap, and a number gets one only from its third lockout, and only if it has an account (review TB-R5).
  - a log-in code that never comes: the number isn't at its code step (`code_needed` comes first), or it has no account.
  - **The daily cap:** its log line isn't kept while Workers Logs are off, but `code_sends` keeps every send for 2 days. This counts the last day's sign-up and reset sends, for all numbers: `W d1 execute tbph-care-alpha --remote --config deploy/wrangler.alpha.jsonc --command "SELECT count(*) AS sends FROM code_sends WHERE purpose <> 'login' AND sent_at > (CAST(strftime('%s','now') AS INTEGER) - 86400) * 1000"`. At `SENDS.daily` or more, the cap is holding, and it frees up as the day's sends age out. One number's count can't be read: the table keeps only a keyed hash of it.
- **At the handover:** delete the alpha database and Worker and revoke the alpha token, after production passes its tests (MY-CARE-PLAN 9.3). Nothing moves from the alpha to production.

### 9.1 The retention job (phase E)

- **What runs it:** the Worker's `scheduled` handler (`worker/app.ts`), once a day. The alpha's and production's Wrangler configs need the cron `0 18 * * *` (02:00 Manila), with Workers Logs off (T10).
- **What it does:** `worker/retention.ts`, and MY-CARE-PLAN 3.4.
  - It deletes expired sessions and codes, old code sends, sign-in guards and share tries, used or expired one-time codes, old invitations, and old audit rows. Each run writes one `retention_purge` audit row, whose `target` holds the run's counts as `deleted=<n>,failed=<m>`, numbers only (review TB-R16): `deleted` is the accounts it deleted, unused patients' and unfinished sign-ups' together, and `failed` the deletions that failed.
  - It deletes patients' accounts unused for the inactive period, unless a share is live with a health worker who isn't suspended (review TB-R1, decision MC16), the way a person's own deletion would. It also deletes sign-ups that never made a profile.
- **When it refuses:** with the settings wrong, or while the API is paused (`CARE_API=off`). A pause means hands off until someone looks. A refused run fails too (review TB-R16), so while the API is paused, every night shows a failed run. That's expected.
- **Production refuses to run while any period is a placeholder** (`retention_placeholders` in the log). Setting the periods, with the DPO (decision 5), means changing:
  - `RETENTION` and `PLACEHOLDERS` in `worker/retention.ts`;
  - `INACTIVE_MONTHS` in `src/lib/care/limits.ts`, which W65 shows and a test holds to the job's period.
- **A failed deletion** is logged as `erase_failed` and skipped. The next day's run tries it again.
  - **The run then fails** (review TB-R16), and so does a run that throws or refuses.
  - **Where to look:** while Workers Logs are off (T10), the log lines aren't kept, so the failed cron runs in Cloudflare's metrics for the Worker are the sign. Look there now and then (unverified where the dashboard shows it). The run's own `retention_purge` row says it too (below).
- **Check that it runs, now and then:** the newest `retention_purge` row should be under about 48 hours old, with `failed=0`:
  ```
  W d1 execute tbph-care-alpha --remote --config deploy/wrangler.alpha.jsonc --command "SELECT datetime(at / 1000, 'unixepoch') AS ran_utc, target FROM audit_log WHERE action = 'retention_purge' ORDER BY at DESC LIMIT 1"
  ```
  - **Older, or no row:** the job hasn't run, or no run reached its last batch, which writes the row. Check that the API isn't paused (a paused API refuses every run), and look for failed cron runs.
  - **`failed` above 0:** some deletions failed and wait for the next run. If it stays above 0 night after night, tell the lead: the row doesn't say which account, and neither do the `erase_failed` log lines, which carry a request id only.

## 10. Handover

The checklist is in `docs/MY-CARE-PLAN.md`, section 9.3. Production is set up with sections 2 to 4 of this file, using production's names, a new token and new secrets, and `ENVIRONMENT=production`. This file is then updated with production's real names (not ids) and its access table.

## 11. Still to fill in

- The DPO, the incident lead and the breach response team (decision 5).
- The final consent wording and its notice version (W34, decision 5). Until then production refuses to start on any draft, a version starting `care-draft-` (`consent_draft`; section 2.2); the final version never starts with it.
- The retention periods and the inactive-account rule (decision 5; MY-CARE-PLAN 13.37 and 13.38).
- For a breach (section 7, found in phase F's drill D2):
  - counsel, to confirm the 72 hours;
  - how a notice reaches the National Privacy Commission (unverified);
  - the notice templates, for the Commission and for the people affected;
  - whom the alpha's testers tell (section 3, step 12): the owner until someone is named.
- Who at Amazing Labs holds Cloudflare and GitHub access (decision 9), and the production column of section 2.3.
- The SMS provider, its secret's name, its daily cap and the alert (decision 1).
- Production's per-client limit on the public auth routes: its own number (the alpha's is 60 a minute, decision MC11) and a namespace id no other binding in that account uses.
- Turnstile keys and secret names (question N3).
- The real domain and its DNS (Q7; MY-CARE-PLAN 2.2).
- The exact Cloudflare token permission names, and confirmation of Wrangler's `--remote`, `rollback` and `secret put` piping on the pinned Wrangler (unverified here).
- Retention periods and the alpha's wipe day (decision 5).
- The notification templates (Commission and data subjects), in English and Filipino.
- The tester brief's wording.
- The rotation schedule for production.
- Whether `post-deploy-check`'s care mode needs the alpha's address in a variable.
- An admin page. Until then, `scripts/care-admin.mjs` stands in for it (sections 3, 7 and 9).
- Production's admin action that deletes another person's account, which waits for the DPO (decision 5). The alpha has `erase` (sections 7 and 9; review TB-R14).
- The other findings of the ca11f82 review, planned for before production. The plan stays outside the repository while they're open.
- T10 against the configs: keep all Workers Logs off and rely on failed cron runs and the `retention_purge` row's counts (9.1), or keep console lines with only invocation logs off.
