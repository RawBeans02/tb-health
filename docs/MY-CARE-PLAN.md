# TB PH "My care": phase A plan

Status: **draft for the TB Health lead's review, then the owner's approval.** Nothing in it is built.
Written 18 November 2026 on `plan/my-care`, from `design/v8/design_handoff_tb_ph/reference/my-care-build-plan.md` (the build plan), `design/v8/HANDOFF.md`, the three preview pages (`Account.dc.html`, `MyCare.dc.html`, `Doctor.dc.html`), `tbph-care.js`, `tbph-sheet.js`, `tbph-qr.js`, and the repository as it is today.

**What phase A allows (V28).** This is a document only. Until the owner approves it and answers decisions 1 to 6: no code that stores data, no Cloudflare resources, no SMS or email service. No real patient data goes into the alpha at any point. The schema, migrations and API below are text for review, not files.

Facts checked on the web carry a source number from section 14. Anything I couldn't confirm from an official source is marked **(unverified)**.

## Summary

- **What My care is.** Accounts for patients and invited health workers. A patient keeps their stage, medicines and daily "taken" marks, visits, results, how they feel, missed-dose reasons, weight, questions and household counts. They share the record with a health worker by code. The health worker sees who needs a check-in first, logs check-ins, answers questions, adds notes and updates the stage.
- **The app records; it never prescribes.** No dose advice, no reading of complaints or results. "Needs a check-in" is a prompt to follow up, not a diagnosis.
- **Recommendation: Cloudflare Workers with static assets and D1, as a separate deployment.**
  - The **alpha** is a new Worker in the TB Health Cloudflare account, on its own `workers.dev` address, with its own D1 database, made-up data only and a closed sign-up.
  - The **public site stays exactly as it is**, on Pages at https://tb-ph.pages.dev, released as HANDOVER describes. Its build leaves My care out (V27).
  - **Production** is a Worker in Amazing Labs' account, at the organisation's real domain, created at the handover (build plan section 9). That is when the public site moves too, because the address changes then anyway.
- **Why Workers.** Cloudflare's Pages overview says "Start new projects with Workers" [S1]. The Worker runs only for `/api/*`, so the pages stay static and free [S5, S7]. Workers also has things this feature needs that Pages lacks: cron triggers for retention and the alpha wipe, Workers Logs controls, and gradual deployments [S2].
- **Accounts.** Better Auth (MIT, as the build plan proposes) with its phone-number plugin: an SMS code at sign-up and PIN reset, then a 6-digit PIN every day. Four things we add or change: per-account PIN lockout, a secret pepper on PIN hashes, health worker invitations, and cookies set to `SameSite=Strict` instead of the library's `Lax`. A phase B spike decides whether it fits the free plan's 10 ms CPU limit (unverified).
- **One rule, one place.** "Needs a check-in" runs only in the Worker, on read, against the server clock. It compares UTC instants and takes day boundaries in Asia/Manila. A check-in at 09:00 no longer clears a flagged complaint saved at 15:00 the same day (section 4).
- **Blocking now:** the owner's decisions 1 to 6, plus 9 for the handover (section 11). The consulting doctor's list goes through the owner (section 12).
- **Must change before any API exists:** the service worker caches every same-origin page and GET today, and the site's headers block the camera. Section 13 lists these and the other conflicts found.

## 1. Scope

**Version 1 does** (build plan section 1, plus the 18 Nov additions in HANDOFF):
- **Accounts:** patients sign up themselves; health workers join by invitation only; admins issue invitations and verify workers but see no records.
- **The patient's record:**
  - stage, with history;
  - medicines with their times;
  - a daily "taken" mark per dose, with Undo;
  - consultations, results and the next visit;
  - the six record types added on 18 November:
    - how I feel: a daily check-in with ten choices and a note, two complaints flagged;
    - missed-dose reasons;
    - weight;
    - questions for the health worker, with answers;
    - household counts, with no names;
    - the health worker's check-ins: phone call, text, or home or clinic visit, with what was agreed.
- **Sharing:** by the health worker's code, or by a one-time code the patient shows as text or QR. The patient can stop sharing at any time.
- **The health worker's view:** the patient list with filters (All, Needs a check-in, Reported a problem, On track), a patient's record, add a note and remove their own, update the stage, log a check-in, answer a question.
- **Rights:** export, correction (retract and re-enter: Remove, with a confirmation; MC20) and deletion, in the app.

**Not in version 1:** sending reminders (the switch only stores a choice: see 13.18), photos of results, medical background, the Android and iOS apps, a treatment supporter, search, and the "Suggested next, not built" items in HANDOFF.

**What stays the same:** every public page, its static build, its release process and its privacy behaviour. My care's routes and tab exist only in builds made with `TBPH_CARE=true`. The one shared fix that touches a public page, the sheet's scrolling, ships as its own public release (section 2.5).

## 2. Architecture

### 2.1 The two options

The site is a static Astro 7 build (`output: 'static'`, no adapter) deployed by direct upload with `wrangler pages deploy` (HANDOVER). Both options keep Astro static. Only the API is code that runs on the server.

| | A. Pages + Functions | B. Workers with static assets (recommended) |
|---|---|---|
| How the API runs | A `functions/` folder, uploaded by `wrangler pages deploy` (direct upload supports Functions only through Wrangler [S13]) | One Worker; `assets.directory` is `dist/`; `run_worker_first: ["/api/*"]` runs the Worker only for the API [S7] |
| Static requests | Free and unlimited when `_routes.json` excludes them [S11, S12] | Free and unlimited [S4, S5] |
| API requests, free plan | Count as Workers requests: 100,000 a day [S11, S4] | Same: 100,000 a day, 10 ms CPU each [S4, S6] |
| D1 | Binding in config [S2] | Binding in config [S2] |
| `_headers`, `_redirects` | Yes | Yes, read the same way [S2, S3]; **not applied to responses the Worker makes** [S10] |
| 404s | Nearest `404.html` (today) | `not_found_handling: "404-page"` serves the nearest `404.html` with a 404 [S9] |
| `/places` to `places.html` | Works today | `html_handling: "auto-trailing-slash"` serves `places.html` for `/places` [S8] |
| `/fil` next to a `fil/` folder | Works today | **Not covered by the docs** [S8]: must be tested before the public site moves |
| Cron triggers (retention, alpha wipe) | No [S2] | Yes: 5 per account on the free plan [S6] |
| Workers Logs (and turning them off) | No [S2] | Yes [S2, S21] |
| Custom domain with DNS outside Cloudflare | Yes | **No** [S3] |
| Address | `*.pages.dev` | `*.workers.dev`, or a custom domain. A Worker can't take over `tb-ph.pages.dev` (unverified) |
| Where Cloudflare is going | "Start new projects with Workers" [S1]; the migration guide says Workers has "a distinctly broader set of features" [S2] | |

### 2.2 Recommendation

**Option B, as a separate deployment.** Reasons:
- **It keeps the public site untouched.** The alpha is a second deployment, so `tb-ph.pages.dev`, its installed apps and its release process don't change. The public site moves only once, at the handover, when it moves account and address anyway (build plan section 9: "testers reinstall after the move").
- **Static stays static.** With `run_worker_first: ["/api/*"]`, page requests never run code, as with Pages and `_routes.json`.
- **It has what My care needs and Pages lacks:** cron triggers for retention jobs and the alpha wipe, control over Workers Logs (so health data stays out of logs), and gradual deployments [S2].
- **It is where Cloudflare puts its effort** [S1, S2]. Starting the database-backed part on Pages would mean a second migration later.

**What could change the answer:**
- **The real domain (Q7, still open).** A Worker needs the domain's DNS on Cloudflare [S3]. If Amazing Labs keeps its DNS elsewhere, production stays on Pages + Functions. The API code is the same either way: the handler is a plain `fetch(request, env)` function, so this costs a different config file, not a rewrite.
- **`/fil` on Workers.** Before the public site moves, a test copy must pass `post-deploy-check` on a Worker, including `/fil`, `/fil/places` and the three 404 pages.

### 2.3 Costs on the free plan

| Item | Free plan | Enough? |
|---|---|---|
| API requests | 100,000 a day [S4] | Yes. An estimate: 1,000 patients each making 30 API calls a day is 30,000. The alpha needs a few hundred. |
| CPU per request | 10 ms [S6] | **Measured in phase B** (`docs/MY-CARE-SPIKE.md`): Better Auth's default scrypt costs about 45 ms of CPU a hash on the builder's Mac, over the limit. The alpha uses our own hash at a lower cost, about 6 ms a log-in end to end (T2; the lead, 23 Nov 2026). Production uses the library's default cost, on Workers Paid (N8). |
| Static asset requests | Free and unlimited [S4] | Yes. They don't run the Worker with `run_worker_first` limited to `/api/*`, so they shouldn't count toward the 100,000 (unverified: the docs say "free and unlimited" without saying so). |
| Static files per version | 20,000 [S6] | Yes: about 4,200 place pages plus the rest today. |
| D1 reads | 5 million rows a day [S4] | Yes, if the patient list is one batched read (section 5.6). |
| D1 writes | 100,000 rows a day [S4] | Yes: about 10 writes per patient a day. |
| D1 size | 500 MB per database, 5 GB per account, 10 databases [S14] | Yes: text records only. |
| D1 queries per request | 50 [S14] | Yes, with `db.batch()`: a batch counts as one query against this limit [S14]. |
| Time Travel (point-in-time restore) | 7 days [S14, S15] | Enough for the alpha, short for production. |
| Workers Logs | 0.5 GB a day, 7 days kept, on Cloudflare's Observability pricing from 1 December 2026 (it was 200,000 events a day and 3 days [S4]) | Off for now (section 7, T10; decision MC19). |
| Turnstile | Free, unlimited challenges, 20 widgets [S22] | Needs the owner's OK (N3). |
| SMS | Paid per message, provider to choose (decision 1) | **The only certain running cost.** No price here: none was checked. |

**Recommendation for production: Workers Paid**, "a minimum charge of $5 USD per month for an account" [S4]. It gives 30 days of Time Travel instead of 7 [S15], CPU up to 30 seconds by default instead of 10 ms [S6], and no 429s when the free daily limit runs out [S5]. The alpha stays on the free plan unless the phase B measurement says PIN hashing doesn't fit. With the library's default cost it doesn't, so the alpha uses a lower cost behind the pepper (T2). If the alpha's own figures (8.5) show requests over 10 ms, that goes to the owner. Sign-up and an isolate's first request are the close ones.

### 2.4 Shape in the repository (planned, phase B onwards)

```
worker/                    the API Worker (TypeScript, its own tsconfig)
  index.ts                 fetch(): /api/* here, everything else to the ASSETS binding
  routes/                  auth, me, care (patient), worker (health worker), admin
  access.ts                session, role, consent and share checks; the access table (5.2)
  rule.ts                  "needs a check-in" (pure: history in, status out) (4)
  time.ts                  UTC instants and Asia/Manila dates (4.2)
  db/                      queries; every record query takes a PatientScope (5.5)
  labels.ts                the reviewed lists: complaints, flags, reasons, stages (versioned)
migrations/                0001_auth.sql to 0006_sharing.sql (3)
deploy/                    wrangler.alpha.jsonc.tmpl, wrangler.production.jsonc.tmpl: no ids inside
src/care-pages/            /care, /care/account, /care/patients and /fil twins, injected only when TBPH_CARE=true
src/islands/care/          MyCare, Account, Patients islands (Preact, as the other islands)
src/lib/care/              client: API client, phone, formatting, field limits, sign-up's refusals. No rule, no flag list.
tests/unit/care/  tests/api/  tests/e2e/care/
```

- **As built in phase C, the copy is in `src/content/`, not `src/lib/care/` (B12):** `mycare.ts`, `account.ts` and `careChrome.ts`, flat files as the rest of the site's. `tests/unit/parity.test.ts` and the release gate read only flat `src/content/*.ts`; the gate counts care strings in a care build only, so a public build's output doesn't change. `careChrome` holds the tab and nav labels apart from `chrome.ts`, which ships whole in every page's in-place JSON.

- **Astro stays `output: 'static'`** with no adapter. The Worker is a separate entry that Wrangler bundles at deploy.
- **The Worker's config is a template.** HANDOVER says the account ID is in no repo file; the build plan says "everything lives in the repository". Both hold if the repo keeps templates with every setting except ids, and the deploy line fills in `CLOUDFLARE_ACCOUNT_ID` and the D1 id from the environment into an ignored file.
- **Proposed addresses:** `/care` (My care), `/care/account` (sign up, log in), `/care/patients` (My patients), and `/fil/care…`. One prefix keeps the service worker rule, the headers and the tests simple. The names are a proposal for the owner.

### 2.5 Keeping My care off the public site (V27)

- **A build switch,** `TBPH_CARE`, read the way `TBPH_CHECK` is (`astro.config.mjs`). Unlike `TBPH_CHECK` it **defaults to false**, so a public build can't include My care by accident.
- With it off, nothing of My care exists in `dist/`:
  - no `/care` pages (injected routes, like `src/check-pages`);
  - no tab, header link, footer link or shortcut: `src/lib/nav.ts` gains `care` in its one route list, filtered by `features.care`, as `check` is filtered by `features.check`;
  - no "My care" or "Aking gamutan" strings and no `/api/` references. A check like `check-links`'s `CHECK_NAMES` fails the build if any appear.
- **The release gate** (`npm run release-check`) refuses a Pages release built with `TBPH_CARE=true`. That key can't be accepted: shipping My care is a separate owner decision.
- The alpha builds with `TBPH_CARE=true` and `TBPH_PRODUCTION=` (noindex, as test copies are today).

**What the public build sees.** Some changes are in files the public site shares. Each is either gated by the switch, or shipped to the public site on its own:
- **Gated by `TBPH_CARE`, so a public build is unchanged:**
  - the `care` entry in `nav.ts`;
  - the injected pages;
  - the service worker's network-only route for `/api` and `/care` (`build-sw.mjs` passes the switch in as a define, as it does the precache list);
  - the `camera=(self)` header for `/care/patients` in `headers.ts`;
  - the sheet's `form` layout and centred card, in new classes used only by care.
- **Shipped to the public site on its own:** the sheet body fix (`min-height: 0` and `grid-auto-rows: max-content`, 6.2) also affects the Places Filters sheet. It goes out as a normal public release, with the Places browser suites re-run and the owner's yes.
- **The proof:** build `main` and the phase branch, both with `TBPH_CARE` unset, and compare `dist/` file by file. The only differences allowed are the ones listed for a public release. The public browser suites run as well.

### 2.6 What changes in today's release process

- **Public site: nothing now.** HANDOVER's "Each release" stays as it is. Only the gate gains the `TBPH_CARE` refusal above.
- **The alpha gets its own lines** (RUNBOOK sections 3 and 4), in HANDOVER's one-line subshell form, with **its own API token and Keychain item** (`tbhealth-care-alpha`). The Pages release token is not widened. The owner runs every line; the builder and lead never hold a token.
- **Migrations are a release step.** They run before the deploy and are additive only: add tables and columns, never drop or rename in the same release (expand, then contract in a later one).
- **`post-deploy-check` grows two modes:**
  - public pages still answer with no `Set-Cookie` and HTML identical to `dist/`;
  - on a care build, `/api/v1/health` answers with the API's own headers (`Cache-Control: no-store`, `nosniff`, HSTS, no CORS), because `_headers` doesn't reach Worker responses [S10].
- **At the handover** the public release becomes a Worker deploy in Amazing Labs' account (section 9.3).

## 3. Data model (D1)

### 3.1 Conventions

- **Ids:** random, at least 128 bits, as text. Never a name, phone number or anything that reveals TB.
- **Instants:** `INTEGER`, milliseconds since 1970 in UTC, always from the Worker's clock (`Date.now()`), never from the phone. Columns end in `_at`.
- **Dates a record refers to:** `TEXT` `YYYY-MM-DD`, a calendar date in Asia/Manila. Columns end in `_on`. `CHECK (x = date(x))` rejects anything that isn't a real date.
- **Times of day:** `TEXT` `HH:MM`, Manila time, for medicine times and the reminder.
- **Authorship:** every entry records who entered it and in which role (build plan section 5).
- **No silent changes:** entries are never edited in place. A change adds a row and marks the old one superseded, or marks an entry retracted. A retracted entry leaves every view, the patient's and their health workers', and stays in the patient's download with the time it was retracted (`retracted_at`). The history stays for the record.
- **Foreign keys** are enforced by D1 by default [S17]. `ON DELETE CASCADE` from the patient makes account deletion complete.
- **Triggers and partial indexes:** D1's docs list the PRAGMAs that report them but don't say outright that they're supported [S18]. Phase B checks both on a local D1 first (unverified).

### 3.2 Migrations

Numbered files in `migrations/`; Wrangler records applied ones in `d1_migrations` [S19]. They follow the phases: 0001 to 0003 in phase B (accounts and the audit log), 0004 and 0005 in phase C (the record), 0006 in phase D (sharing).

**No back-dating.** History can't be rewritten, because the server refuses dates before today (Manila) wherever a date changes what was due:
- a medicine's `starts_on` and `ends_on`;
- a stage change's `effective_on`, which the server sets to today.

`treatment_start_on` may be in the past: it only drives the progress bar. Records of past events (a consultation's `seen_on`, a result's `result_on`) may be in the past too: they don't change what was due.

**0001_auth.sql: the library's tables.** Generated by Better Auth's CLI for the pinned version, reviewed, and committed as SQL. The CLI can't reach D1 itself [S25], so the generated file is applied with Wrangler like the others. The phone plugin adds two columns to `user` [S23]. Indicative shape only; the generated file wins:

```sql
-- user: name holds a placeholder ('account'): the display name is profiles.display_name only.
-- email is required by the library, so it holds a random placeholder such as
-- 'k3j9…@users.invalid', never a real address or the phone number.
CREATE TABLE "user" (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  emailVerified INTEGER NOT NULL, image TEXT, phoneNumber TEXT UNIQUE, phoneNumberVerified INTEGER,
  createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL);
CREATE TABLE session (id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE, expiresAt INTEGER NOT NULL, createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL,
  ipAddress TEXT, userAgent TEXT);
CREATE TABLE account (id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  accountId TEXT NOT NULL, providerId TEXT NOT NULL, password TEXT,   -- the peppered PIN hash
  createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL);
CREATE TABLE verification (id TEXT PRIMARY KEY, identifier TEXT NOT NULL, value TEXT NOT NULL,
  expiresAt INTEGER NOT NULL, createdAt INTEGER, updatedAt INTEGER);   -- SMS codes
```

Phase B found that the library stores session tokens as they are, and keeps `ipAddress` and `userAgent` empty when it sees only the Cookie header (`docs/MY-CARE-SPIKE.md`). The lead accepted the tokens as they are (T3).

**0002_people.sql: roles, consent, health workers, invitations, sign-in guards, codes.**

Changed on 23 Nov 2026, before any database outside the builder's Mac applied it (the lead's calls b and c, after the phase B spike). It now has T24's count in `login_guards`, a `'login'` purpose and an index on `code_sends.sent_at`, and the `codes` table. The phone plugin keeps codes in plain text and makes them itself, so the codes are ours: HMACs only, 5 minutes, 3 tries, one use, and the alpha's fixed test code (T18). The plugin's `verifyOTP` hook checks this table.

```sql
CREATE TABLE profiles (
  user_id      TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  role         TEXT NOT NULL CHECK (role IN ('patient', 'worker', 'admin')),
  display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 1 AND 60),
  lang         TEXT NOT NULL DEFAULT 'en' CHECK (lang IN ('en', 'fil')),
  adult_confirmed_at INTEGER,            -- decision 6: an "I am 18 or older" tick; no birth date
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);

CREATE TABLE consents (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('health_records')),
  notice_version TEXT NOT NULL,          -- the privacy notice and consent text shown, e.g. 'care-2026-12-01'
  lang           TEXT NOT NULL CHECK (lang IN ('en', 'fil')),
  agreed_at      INTEGER NOT NULL,
  withdrawn_at   INTEGER,
  CHECK (withdrawn_at IS NULL OR withdrawn_at >= agreed_at)
);
CREATE INDEX consents_user ON consents (user_id, agreed_at DESC);

CREATE TABLE workers (
  user_id           TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  facility_id       TEXT NOT NULL,         -- the site's place id (data/place-ids.json)
  share_code        TEXT NOT NULL UNIQUE,  -- shown to patients; the worker can replace it
  verified_by       TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  verified_at       INTEGER,
  verification_note TEXT CHECK (length(verification_note) <= 200),  -- how it was checked; never an ID or licence number
  suspended_at      INTEGER,
  created_at        INTEGER NOT NULL
);

CREATE TABLE invitations (
  id          TEXT PRIMARY KEY,
  code_hash   TEXT NOT NULL UNIQUE,        -- HMAC of the code; the code itself is shown once
  phone_e164  TEXT NOT NULL,               -- it works only for this number
  facility_id TEXT NOT NULL,
  created_by  TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,            -- 7 days
  used_by     TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  used_at     INTEGER,
  revoked_at  INTEGER
);

CREATE TABLE signup_allowlist (            -- the alpha's closed sign-up: made-up numbers only
  phone_e164 TEXT PRIMARY KEY,
  label      TEXT CHECK (length(label) <= 40),   -- e.g. 'tester 3'; never a real name
  added_at   INTEGER NOT NULL
);

CREATE TABLE login_guards (                -- per-number PIN lockout (7, T2)
  phone_hmac   TEXT PRIMARY KEY,           -- HMAC of the number, so unknown numbers are guarded too
  failures     INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL,
  locked_until INTEGER,
  lockouts     INTEGER NOT NULL DEFAULT 0,
  wrong_since_login INTEGER NOT NULL DEFAULT 0  -- T24's notice: wrong PINs since the last log-in
);

CREATE TABLE code_sends (                  -- SMS caps per number and per day (7, T1 and T19)
  phone_hmac TEXT NOT NULL,
  purpose    TEXT NOT NULL CHECK (purpose IN ('signup', 'reset', 'login')),
  sent_at    INTEGER NOT NULL
);
CREATE INDEX code_sends_phone ON code_sends (phone_hmac, sent_at);
CREATE INDEX code_sends_time ON code_sends (sent_at);   -- the daily cap on all codes (T19)

CREATE TABLE codes (                       -- one live code per number and purpose (T1, T18, T24)
  phone_hmac TEXT NOT NULL,                -- HMACs only: no number and no code is kept
  purpose    TEXT NOT NULL CHECK (purpose IN ('signup', 'reset', 'login')),
  code_hmac  TEXT NOT NULL,
  expires_at INTEGER NOT NULL,             -- 5 minutes
  attempts   INTEGER NOT NULL DEFAULT 0,   -- 3 wrong tries spend it
  PRIMARY KEY (phone_hmac, purpose)
);
```

`login_guards.window_start` marks the first wrong try of a run. Nothing reads it yet (the lead's call d).

**0003_audit.sql.**

```sql
CREATE TABLE audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  at         INTEGER NOT NULL,
  actor_id   TEXT,                  -- no foreign key: rows outlive accounts, as random ids
  actor_role TEXT NOT NULL CHECK (actor_role IN ('patient', 'worker', 'admin', 'system')),
  patient_id TEXT,                  -- whose record, if any
  action     TEXT NOT NULL CHECK (action IN (
    'signup', 'login', 'login_failed', 'locked', 'logout', 'logout_all', 'pin_reset',
    'consent_agreed', 'consent_withdrawn', 'export', 'account_deleted',
    'share_added', 'share_revoked', 'patient_code_issued', 'patient_code_redeemed',
    'record_viewed', 'note_added', 'stage_set', 'checkin_added', 'answer_added',
    'medicine_added', 'medicine_ended', 'entry_retracted',
    'invite_issued', 'invite_revoked', 'worker_verified', 'worker_suspended', 'name_changed',
    'allowlist_changed', 'retention_purge')),
  target     TEXT,                  -- 'table:id' of the row touched; never its content
  request_id TEXT
);
CREATE INDEX audit_patient ON audit_log (patient_id, at DESC);
CREATE INDEX audit_actor ON audit_log (actor_id, at DESC);
CREATE TRIGGER audit_append_only BEFORE UPDATE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
```

- **What is audited:** every health worker read and write, every admin action, sign-in and security events, and the patient's sharing, export, consent and deletion. A patient's routine entries aren't audited: their rows already say who entered them and when, and that keeps D1 writes down.
- **Deletes:** only the retention job deletes audit rows, older than the retention period (decision 5), and it audits itself (`retention_purge`). A test checks no other code deletes from `audit_log`.

**0004_record.sql: the patient's record.**

*As built (phase C, B1):* a patient's `patients` row is made at sign-up (`worker/db/people.ts` `addPerson`), and every record write makes sure it exists.

```sql
CREATE TABLE patients (
  user_id             TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  treatment_start_on  TEXT CHECK (treatment_start_on = date(treatment_start_on)),
  planned_months      INTEGER NOT NULL DEFAULT 6 CHECK (planned_months BETWEEN 1 AND 36),
  next_visit_on       TEXT CHECK (next_visit_on = date(next_visit_on)),
  next_visit_place    TEXT CHECK (length(next_visit_place) <= 120),
  next_visit_place_id TEXT,
  reminder_on         INTEGER NOT NULL DEFAULT 0 CHECK (reminder_on IN (0, 1)),
  reminder_time       TEXT CHECK (reminder_time GLOB '[0-2][0-9]:[0-5][0-9]' AND reminder_time <= '23:59'),
  updated_at          INTEGER NOT NULL
);

-- The stage has a history, so what was due on a past day never changes (4.3).
CREATE TABLE stage_changes (
  id           TEXT PRIMARY KEY,
  patient_id   TEXT NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
  stage        TEXT NOT NULL CHECK (stage IN ('screening', 'testing', 'intensive', 'continuation', 'done')),
  effective_on TEXT NOT NULL CHECK (effective_on = date(effective_on)),
  set_by       TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  set_by_role  TEXT NOT NULL CHECK (set_by_role IN ('patient', 'worker')),
  created_at   INTEGER NOT NULL
);
CREATE INDEX stage_changes_patient ON stage_changes (patient_id, effective_on, created_at);

-- A medicine is never deleted: it ends. Its times never change: a new time is a new medicine.
CREATE TABLE medicines (
  id              TEXT PRIMARY KEY,
  patient_id      TEXT NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
  name            TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),   -- typed as prescribed
  amount          TEXT CHECK (length(amount) <= 60),
  note            TEXT CHECK (length(note) <= 120),
  starts_on       TEXT NOT NULL CHECK (starts_on = date(starts_on)),
  ends_on         TEXT CHECK (ends_on = date(ends_on)),
  entered_by      TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  entered_by_role TEXT NOT NULL CHECK (entered_by_role IN ('patient', 'worker')),
  created_at      INTEGER NOT NULL,
  ended_by        TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  ended_at        INTEGER,
  CHECK (ends_on IS NULL OR ends_on >= starts_on)
);
CREATE INDEX medicines_patient ON medicines (patient_id, starts_on);

CREATE TABLE medicine_times (
  id          TEXT PRIMARY KEY,
  medicine_id TEXT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  time_of_day TEXT NOT NULL CHECK (time_of_day GLOB '[0-2][0-9]:[0-5][0-9]' AND time_of_day <= '23:59'),
  UNIQUE (medicine_id, time_of_day)
);

-- One live row per dose and day. Undo keeps the row and sets undone_at.
CREATE TABLE doses (
  id               TEXT PRIMARY KEY,
  patient_id       TEXT NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
  medicine_time_id TEXT NOT NULL REFERENCES medicine_times(id) ON DELETE CASCADE,
  dose_on          TEXT NOT NULL CHECK (dose_on = date(dose_on)),
  taken_at         INTEGER NOT NULL,       -- when "Mark as taken" was pressed (server clock)
  undone_at        INTEGER,
  CHECK (undone_at IS NULL OR undone_at >= taken_at)
);
CREATE UNIQUE INDEX doses_live ON doses (medicine_time_id, dose_on) WHERE undone_at IS NULL;
CREATE INDEX doses_patient_day ON doses (patient_id, dose_on);

CREATE TABLE consultations (
  id            TEXT PRIMARY KEY,
  patient_id    TEXT NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
  seen_on       TEXT NOT NULL CHECK (seen_on = date(seen_on)),
  place         TEXT CHECK (length(place) <= 120),
  seen_by       TEXT CHECK (length(seen_by) <= 80),
  notes         TEXT NOT NULL CHECK (length(notes) BETWEEN 1 AND 2000),
  next_visit_on TEXT CHECK (next_visit_on = date(next_visit_on)),
  author_id     TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  author_role   TEXT NOT NULL CHECK (author_role IN ('patient', 'worker')),  -- a worker's "Add a note" is a consultation
  created_at    INTEGER NOT NULL,
  retracted_at  INTEGER,
  retracted_by  TEXT REFERENCES "user"(id) ON DELETE SET NULL
);
CREATE INDEX consultations_patient ON consultations (patient_id, seen_on DESC);

CREATE TABLE results (
  id           TEXT PRIMARY KEY,
  patient_id   TEXT NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
  result_on    TEXT NOT NULL CHECK (result_on = date(result_on)),
  kind         TEXT NOT NULL CHECK (kind IN ('xpert', 'smear', 'xray', 'other')),
  text         TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 500),          -- as written on the result
  author_id    TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  author_role  TEXT NOT NULL CHECK (author_role IN ('patient', 'worker')),
  created_at   INTEGER NOT NULL,
  retracted_at INTEGER,
  retracted_by TEXT REFERENCES "user"(id) ON DELETE SET NULL
);
CREATE INDEX results_patient ON results (patient_id, result_on DESC);
```

**0005_daily.sql: the six record types added on 18 November.** Each complaint, missed-dose reason and check-in has a UTC instant, and the date it refers to where that differs. A missed dose itself has no row: it is a due dose with no mark on a day that has closed. Its time is fixed by the date, as the end of that Manila day (4.3), and `missed_reasons.recorded_at` stores when the patient explained it.

```sql
-- How I feel. One entry per save; changing the day's entry supersedes the last one.
CREATE TABLE feelings (
  id            TEXT PRIMARY KEY,
  patient_id    TEXT NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
  feel_on       TEXT NOT NULL CHECK (feel_on = date(feel_on)),   -- the Manila date it is about (today)
  recorded_at   INTEGER NOT NULL,                                -- UTC instant of the save
  note          TEXT CHECK (length(note) <= 500),
  list_version  TEXT NOT NULL,                                   -- which reviewed complaint list was shown
  superseded_at INTEGER
);
CREATE INDEX feelings_patient_day ON feelings (patient_id, feel_on, recorded_at);

CREATE TABLE feeling_items (
  feeling_id TEXT NOT NULL REFERENCES feelings(id) ON DELETE CASCADE,
  item       TEXT NOT NULL CHECK (item IN ('fine', 'nausea', 'appetite', 'joint', 'rash',
                                           'tingling', 'dizzy', 'yellow', 'vision', 'other')),
  PRIMARY KEY (feeling_id, item)
);
-- Which items are flagged is not stored: it comes from worker/labels.ts at read time, so it
-- follows the doctor's review. list_version records what the person saw when they saved.

CREATE TABLE missed_reasons (
  id            TEXT PRIMARY KEY,
  patient_id    TEXT NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
  missed_on     TEXT NOT NULL CHECK (missed_on = date(missed_on)),          -- the missed day
  reason        TEXT NOT NULL CHECK (reason IN ('forgot', 'unwell', 'ranout', 'away', 'other')),
  recorded_at   INTEGER NOT NULL,                                         -- UTC instant of the answer
  superseded_at INTEGER
);
CREATE UNIQUE INDEX missed_reasons_live ON missed_reasons (patient_id, missed_on) WHERE superseded_at IS NULL;

CREATE TABLE weights (
  id              TEXT PRIMARY KEY,
  patient_id      TEXT NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
  weighed_on      TEXT NOT NULL CHECK (weighed_on = date(weighed_on)),
  kg_tenths       INTEGER NOT NULL CHECK (kg_tenths BETWEEN 20 AND 3000),  -- 2.0 to 300.0 kg, no floats
  recorded_at     INTEGER NOT NULL,
  entered_by_role TEXT NOT NULL CHECK (entered_by_role IN ('patient', 'worker')),
  superseded_at   INTEGER
);
CREATE UNIQUE INDEX weights_live ON weights (patient_id, weighed_on) WHERE superseded_at IS NULL;

CREATE TABLE questions (
  id               TEXT PRIMARY KEY,
  patient_id       TEXT NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
  text             TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 500),
  asked_at         INTEGER NOT NULL,
  answer           TEXT CHECK (length(answer) BETWEEN 1 AND 1000),
  answered_by      TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  answered_by_name TEXT CHECK (length(answered_by_name) <= 60),   -- as shown: "Answered by {who}"
  answered_at      INTEGER,
  retracted_at     INTEGER,
  CHECK ((answer IS NULL) = (answered_at IS NULL))
);
CREATE INDEX questions_patient ON questions (patient_id, asked_at DESC);

-- Counts only. No names, ages, relationships or contact details of anyone else.
CREATE TABLE households (
  patient_id TEXT PRIMARY KEY REFERENCES patients(user_id) ON DELETE CASCADE,
  total      INTEGER NOT NULL CHECK (total BETWEEN 0 AND 40),
  under_5    INTEGER NOT NULL CHECK (under_5 BETWEEN 0 AND 40),
  checked    TEXT NOT NULL CHECK (checked IN ('all', 'some', 'none')),
  updated_at INTEGER NOT NULL,
  CHECK (under_5 <= total)                 -- the API says so first; this is the last guard
);

CREATE TABLE check_ins (
  id           TEXT PRIMARY KEY,
  patient_id   TEXT NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
  worker_id    TEXT REFERENCES workers(user_id) ON DELETE SET NULL,
  worker_name  TEXT NOT NULL CHECK (length(worker_name) BETWEEN 1 AND 60),
  how          TEXT NOT NULL CHECK (how IN ('call', 'text', 'visit')),
  agreed       TEXT NOT NULL CHECK (length(agreed) BETWEEN 1 AND 1000),
  contacted_at INTEGER NOT NULL,           -- when they reached the patient: the rule uses this
  logged_at    INTEGER NOT NULL,           -- when it was saved (server clock)
  CHECK (contacted_at <= logged_at)
);
CREATE INDEX check_ins_patient ON check_ins (patient_id, contacted_at DESC);
```

Version 1 sets `contacted_at = logged_at`, because the design's "Log a check-in" sheet has no time field. If the owner and the doctor add one (13.17), a worker can enter an earlier time, never a later one.

**0006_sharing.sql.**

```sql
CREATE TABLE shares (
  id          TEXT PRIMARY KEY,
  patient_id  TEXT NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
  worker_id   TEXT NOT NULL REFERENCES workers(user_id) ON DELETE CASCADE,
  created_via TEXT NOT NULL CHECK (created_via IN ('worker_code', 'patient_code')),
  created_at  INTEGER NOT NULL,
  revoked_at  INTEGER,
  revoked_by  TEXT REFERENCES "user"(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX shares_live ON shares (patient_id, worker_id) WHERE revoked_at IS NULL;
CREATE INDEX shares_worker ON shares (worker_id) WHERE revoked_at IS NULL;

-- The code a patient shows as text or QR: one use, 10 minutes (7, T6).
CREATE TABLE patient_codes (
  code_hash  TEXT PRIMARY KEY,             -- HMAC of the code
  patient_id TEXT NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at    INTEGER,
  used_by    TEXT REFERENCES workers(user_id) ON DELETE SET NULL
);
```

*As built in phase D (D2):* `shares` and `patient_codes` are this SQL verbatim. 0006 adds:
- `patient_codes_patient`, so a new code can expire the patient's unused ones (DB8);
- `share_tries`, the sharing-code counts that 5.4 keeps in D1 and that this section had no table for (DB7);
- `weights_patient` and `missed_reasons_patient` on 0005's tables. A patient's page and a health worker's record read those by patient; without the indexes each read scanned every patient's rows (found by the index test in `tests/unit/care/worker-view.test.ts`).

0003's audit `CHECK` and `AUDIT_ACTIONS` gain `share_code_replaced` (DB12).

### 3.3 What is never stored

Per RA 10173's rule of collecting only what's needed (build plan section 6):
- names, ages, relationships or any detail of household members: counts only;
- location, GPS or addresses (the next visit's place is a facility name or the site's place id);
- government or PhilHealth numbers, health worker licence numbers, or any ID;
- a date of birth (decision 6 needs only an "18 or older" tick);
- photos and files (not in version 1);
- free text for a missed dose (the reasons are a fixed list, as designed);
- email addresses (the library's required email field holds a random placeholder);
- IP addresses or device details in record tables. Sign-in guards key on an HMAC of the phone number;
- anything for analytics: there are none, as today;
- in the alpha: any real person's health information, phone number or name (section 9.1).

### 3.4 Retention (proposal for decision 5)

- **The record:** kept while the account is active. Deleted at once when the patient deletes the account, or withdraws consent (section 7, T15).
- **Inactive accounts:** the patient is told in the app, then the record is deleted after a period without sign-in. The period is the owner's (decision 5); 24 months is a placeholder. A live share to a health worker who isn't suspended keeps the account (13.38; decision MC16).
- **Sessions and SMS codes:** deleted when expired, by a daily cron job.
- **Sign-in guards:** not when a lock expires. A guard row's `lockouts` (each lock longer, a code from the third) and its `wrong_since_login` (T24's notice) must outlive the lock. Placeholder, under decision 5: a guard row is deleted 30 days after its last wrong try (the lead, 23 Nov 2026). The job is phase E's, and it needs the time of the last wrong try, which 0002 doesn't keep yet: phase E adds it as a new column.
- **Audit log:** a fixed period (decision 5).
- **Backups:** Time Travel only, 7 or 30 days [S15]. No exported copies kept on personal machines (RUNBOOK section 6).

## 4. The "needs a check-in" rule

### 4.1 What it is, and where it runs

**Where it runs.** One pure function, `needsCheckIn(history, now)` in `worker/rule.ts`. It is called only by the Worker, when it answers `GET /api/v1/worker/patients` and `GET /api/v1/worker/patients/{pid}`. The browser shows the `status` and `reasons` the API returns, and never works them out itself. The flag list (which complaints are flagged) lives only on the server too, so the patient's "Tell your health worker today." comes from the same list (`flagged: true` in the API's reply).

**Computed on read.** Nothing stores a "needs a check-in" flag. The status changes at Manila midnight, when a day closes, with no write and no cron job. `now` is passed in, so tests can set the clock.

**Inputs**, all for one patient: stage history, medicines with their dates and times, live dose marks, feelings with their items, and check-ins.

### 4.2 Times and dates

- **One clock.** Every instant is the Worker's clock at the moment the row is saved. The phone's clock and time zone are never used. A patient abroad still sees Manila days.
- **Comparisons are on integers** (milliseconds UTC), and "after" means strictly greater.
- **Day boundaries are in Asia/Manila.** `time.ts` has the only conversions: `manilaDate(ms)`, and `manilaDayEnd(date)`, which is the next date's 00:00 in Manila. Manila is UTC+8 with no daylight saving time (unverified from an official source). The helper uses the IANA zone through `Intl`, and a unit test pins it to +08:00 so a runtime change shows up (that Workers' `Intl` supports time zones is unverified).
- **Today** is `manilaDate(now)`. The server sets it for every "today" entry: dose marks, How I feel and weight. The phone never sends "today".

### 4.3 Definitions

- **Due on a day `d`:** the medicine times of every medicine active on `d` (`starts_on <= d`, and `ends_on` null or `>= d`), unless the stage in effect on `d` is `done`. The stage in effect on `d` is the latest `stage_changes` row with `effective_on <= d`.
  - As in the prototype, a patient at "Checking symptoms" or "Getting tested" with medicines has doses due, and the month view shows them. The rule just isn't applied in those stages (C12).
  - It differs from `tbph-care.js` in one way: the prototype counts today's medicines and today's stage for every past day, so history changes (13.8). Here both come from history, and back-dating is refused (3.2).
- **Taken on `d`:** live rows in `doses` for `d`.
- **Missed day:** `d` before today, with `due(d) > 0` and `taken(d) < due(d)`. One missed dose makes the day missed, as in the prototype (doctor question C13). Today is never missed while it is open.
- **When a missed day happens:** at `manilaDayEnd(d)`, the moment the day closes (16:00 UTC on `d`). A check-in during that day can't clear it, because the miss wasn't final yet.
- **The missed-days window, `W`:** a named constant. Provisionally it is the prototype's: the seven Manila dates from today minus 6 to today. Since today can't be missed, that looks at six finished days. The other reading of "two missed days in the last seven" is the seven finished days before today. The doctor chooses (C8). The list's line "Missed {n} of the last 7 days" counts the same window.
- **Missed condition:** at least 2 missed days in `W`. Its event instant is the latest `manilaDayEnd(d)` among them.
- **"Or two in a row" adds nothing.** In `tbph-care.js`, `streak` counts consecutive missed days at the end of the same 7-day window, so two in a row are always two in the window. It only appears in the reason text test. It's dropped from the rule; the streak is shown only if the doctor wants it (C9).
- **Flagged complaint:** an item on the server's flag list (provisionally `yellow` and `vision`, pending C1). It counts if the patient's current entry for a date in the flag window still includes it. Provisionally the flag window is the prototype's three days, today and the two days before (C10).
- **When a flagged complaint happens:** when that item was first saved and has stayed in the day's entry since.
  - Walk the day's entries in `recorded_at` order. An item's instant is the `recorded_at` of the entry where it appeared, and resets if a later entry drops it.
  - So editing only the note doesn't re-raise it. Adding a new flagged item, or removing one and adding it back, does (C11).
- **Flag condition:** at least one flagged complaint counts. Its event instant is the latest such instant.
- **Last check-in:** the latest `check_ins.contacted_at` for the patient.
- **Needs a check-in** when either condition holds and has no check-in after its event instant:
  - the missed condition holds, and there is no check-in or the last one is before its event;
  - or the flag condition holds, and there is no check-in or the last one is before its event.
- **Status,** as in the prototype:
  - `done` if the current stage is `done`;
  - `new` if it is `screening` or `testing` (the rule isn't applied: C12);
  - otherwise `check` if it needs a check-in, else `ok`.
- **Reasons returned:** the number of missed days in `W` and their dates, and whether they hold the rule open (`missed_open`); each flagged complaint with its instant, and whether it holds the rule open, with no check-in after it (`open`); the complaints in the last 7 days (for the "Reported a problem" filter); and the last check-in. My patients' why line words only the reasons held open (G2-9): it keeps no count of its own, and names no complaint a check-in answered.

### 4.4 Worked examples

All made up. Times are Manila (UTC in brackets). One medicine, one dose a day, stage `continuation`, provisional windows.

**A. The independent check's case (morning check-in, afternoon complaint).**
- Tue 17 Nov, 09:00 (01:00 UTC): the health worker logs a phone call.
- Tue 17 Nov, 15:00 (07:00 UTC): the patient saves How I feel: "Yellow eyes or skin".
- Tue 18:00: the flag's instant, 07:00 UTC, is after the check-in, 01:00 UTC. **Needs a check-in.**
- The prototype compares dates: Tue is on or after Tue, so it cleared. That was the defect.

**B. Across midnight.**
- Tue 17 Nov, 23:50 (15:50 UTC Tue): the patient saves "Blurred vision".
- Wed 18 Nov, 00:10 (16:10 UTC Tue): the health worker logs a text message.
- Wed 09:00: 16:10 is after 15:50, so the check-in clears it. **On track.**
- Reversed (check-in at 23:50, complaint at 00:10): **needs a check-in**. The complaint is about Wed and still counts.

**C. A check-in during a day that later counts as missed.**
- Sat 14 Nov: no dose marked (missed; it happens at Sun 00:00, 16:00 UTC Sat).
- Mon 16 Nov, 10:00 (02:00 UTC): the health worker calls. Monday's dose isn't taken yet, and never is.
- Monday's miss happens at Tue 00:00 (16:00 UTC Mon).
- Tue 17 Nov, 09:00: two missed days in `W` (Sat 14, Mon 16). The latest event, 16:00 UTC Mon, is after the call, 02:00 UTC Mon. **Needs a check-in.**
- The prototype compares the call's date, Mon, with the last missed date, Mon: on or after, so it cleared.

**D. A flag that ages out with no check-in (a question for the doctor).**
- Mon 16 Nov, 08:00: "Yellow eyes or skin". No check-in follows.
- Wed 18 Nov: Mon is today minus 2, inside the window. **Needs a check-in.**
- Thu 19 Nov: Mon is today minus 3, outside. **On track**, though no one followed up. The prototype does the same. Whether a flagged complaint should stay until a check-in is C10.

**E. Editing an entry.**
- Tue 08:00: "Yellow eyes or skin". Tue 10:00: the worker calls (cleared).
- Tue 12:00: the patient adds a note, still with "Yellow eyes or skin". The item's instant stays 08:00. **On track.**
- If at 12:00 they also add "Blurred vision", that item's instant is 12:00, after the call. **Needs a check-in.**

**F. The window's edge (a question for the doctor).**
- Missed: Wed 11 Nov and Tue 17 Nov. Evaluated Wed 18 Nov.
- Provisional window (Thu 12 to Wed 18): one missed day. **On track.**
- The other reading (Wed 11 to Tue 17): two. **Needs a check-in.**

**G. Two in a row.**
- Missed Mon 16 and Tue 17, evaluated Wed 18. Two missed days in `W`: raised by the count alone. "In a row" changes nothing.

**H. Something new after a check-in.**
- Missed Sat 14 and Mon 16. Check-in Tue 17, 11:00: cleared.
- Wed 18 missed (it happens Thu 00:00). Thu 19, 08:00: three missed days in `W`. The latest event is after the check-in. **Needs a check-in again.**

### 4.5 Tests for the rule

- Each example above as a unit test, with `now` set.
- A property test: random 30-day histories, checked against a slow, obvious version written from section 4.3 alone.
- Tests that adding a medicine today, ending one, or setting the stage to `done` never changes a past day's state, and that every back-dated `starts_on`, `ends_on` or stage is refused with 422.
- A test that the browser bundle contains no copy of the rule or the flag list (a grep of `dist/` for the function name and the flag codes).

*As built in phase D (D1, D5, D12):*
- `worker/rule.ts` `needsCheckIn(history, now)` is pure. Its windows are named constants in `worker/labels.ts`, all [REVIEW]: `RULE_DAYS` 7 (C8), `RULE_MISSED` 2 (C4), `FLAG_DAYS` 3 (C10) and `COMPLAINT_DAYS` 7. `FLAGGED` is yellow eyes or skin and blurred vision (C1). `RULE_DAYS` is apart from `WINDOW_DAYS`, the patient's window for explaining a missed day, so C8's answer can change one without the other (DB15).
- It reads a day's superseded saves too (4.3).
- At every stage it works out `open` and the reasons. Status is `new` or `done` by stage, and otherwise `check` or `ok`; a patient with no stage gets the rule (DB16). The why line follows `open`, and the "Reported a problem" chip counts any complaint in 7 days whatever the status (DB16, DB19).
- Tests: `tests/unit/care/rule.test.ts` has examples A to H, the flag walk, the stages, the past-day invariant, and 400 random histories against a slow version written from 4.3 alone. `tests/e2e/care/no-rule.spec.ts` checks that a care build's scripts have no `needsCheckIn`, no `FLAGGED` and no flagged-items list.

## 5. The API

### 5.1 Conventions

- **Base path** `/api/v1`, same origin as the pages. JSON in and out. Writes need `Content-Type: application/json` (415 otherwise) and a body under 16 KB (413).
- **Sessions:** a cookie, `HttpOnly`, `Secure`, `SameSite=Strict`, with a `__Host-` prefix: `__Host-tbph.session_token`, with `Path=/` and no `Domain`, so no other host under the site's domain can set it (review TB-R10; it was `__Secure-` until then). Better Auth defaults to `Lax` [S26], so we set `Strict`. The pages are static shells that call the API with `fetch` from the same site, so `Strict` costs nothing.
- **Every response sets its own headers** (`_headers` doesn't reach Worker responses [S10]):
  - `Cache-Control: no-store`;
  - `X-Content-Type-Options: nosniff`;
  - `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`;
  - `Strict-Transport-Security` as the site's;
  - `Referrer-Policy: no-referrer`;
  - `Cross-Origin-Resource-Policy: same-origin`.

  There are no CORS headers.
- **Writes check the origin:** `Origin` must equal the site's origin. `Sec-Fetch-Site`, when present, must be `same-origin`. Otherwise 403.
- **A write with no input** (5.3's "none") sends `{}`, as JSON like every other write, DELETE included. The `Content-Type` rule stays: it is part of the cross-site defence (the lead, 23 Nov 2026).
- **Nothing sensitive in URLs.** Paths carry only random ids. Phone numbers, codes, PINs, names and health words travel only in bodies. The only query parameters are a month (`m=2026-11`) and a page cursor.
- **Errors** are codes, never copy: `{"error": {"code": "validation", "fields": {"under_5": "more_than_total"}}}`. The page shows the EN or FIL text and keeps what the person typed (no silent changes).
- **Statuses:**
  - 200, 201, 204;
  - 400 bad JSON;
  - 401 no session, or one past its role's limits (`session_expired`, T3);
  - 403 wrong role, no consent, or a bad origin;
  - 404 not found, **or not shared with you**;
  - 409 conflict;
  - 413, 415;
  - 422 validation;
  - 429 too many tries, with `Retry-After`;
  - 503 when the kill switch is on (RUNBOOK section 7).
- **Instants** go out as ISO 8601 UTC (`2026-11-17T07:00:00.000Z`), **dates** as `YYYY-MM-DD` (Manila).

### 5.2 Access rules

| Rule | Who may call |
|---|---|
| `PUBLIC` | Anyone, rate limited. |
| `SELF` | Any signed-in user, about their own account. |
| `PATIENT` | Role `patient` with consent in force. The record is always the caller's own: `patient_id` comes from the session, never from the request. |
| `WORKER` | Role `worker`, verified and not suspended. |
| `WORKER_NEW` | Role `worker`, not yet verified: sees only their own status. |
| `SHARED` | `WORKER`, and the patient in the path has a live share with this worker. Otherwise **404**, the same as a patient who doesn't exist. |
| `ADMIN` | Role `admin`. **No admin route returns record data.** |

*As built in phase D (D3):* `SHARED` checks the role first: 403 `wrong_role` for a patient or an admin. Then one step checks verified, not suspended and a live share together, and any failure there is **404** (DB1). `WORKER` routes keep 403 `not_verified` and `suspended`. `/me` gains `suspended` for workers (DB17).

### 5.3 Routes

**Accounts**

| Method and path | Access | Input | Output |
|---|---|---|---|
| `POST /auth/code` | PUBLIC | `phone`, `purpose` (`signup`, `reset`, or `login` after the third lockout), Turnstile token if approved | 202, always the same reply (no hint whether the number exists). A `login` code is made only for a number that has an account and whose log-in needs a code now; otherwise none is made and nothing is written (review TB-R5, decision MC13) |
| `POST /auth/signup` | PUBLIC with a valid code | `phone`, `code`, `role`, `display_name`, `invite_code` (workers), `pin`, `consent.notice_version`, `adult: true`, `lang` (optional) | 201 `me`, sets the cookie |
| `POST /auth/login` | PUBLIC | `phone`, `pin`, and `code` after the third lockout (T24) | 200 `me` with `wrong_pin_tries` (T24's notice) and the cookie; 401 one generic error, or `code_needed`; 429 while locked |
| `POST /auth/reset-pin` | PUBLIC with a valid code | `phone`, `code`, `pin` | 204; ends every session of the account. A health worker needs verifying again (T1). An admin's PIN is never set by a code, with a PIN or without (review TB-R3, 27 Nov 2026; it was the lead's 23 Nov call for an admin with a PIN). In the alpha, nor is the PIN of any account that already has one: the test code is shared, so it gets the answer a wrong code gets, with nothing changed (review TB-R2, decision MC12). A tester who forgets their PIN is erased and signs up again (RUNBOOK 9) |
| `POST /auth/admin-setup` | PUBLIC with the seed's setup secret | `phone`, `secret`, `pin` | 204; a seeded admin's first PIN. The secret is one-time and lasts an hour: `scripts/care-seed-admin.mjs` prints it once and stores only its SHA-256. A re-seed makes a new one (review TB-R3) |
| `POST /auth/logout` | SELF | none | 204; ends this session; expires the cookie |
| `POST /auth/logout-all` | SELF | `pin` | 204; ends every session. 401 `invalid_pin`, counted toward the number's lockout; 429 while locked; 401 `code_needed` from the third lockout, when the owner logs in with a code first (T24) |
| `GET /me` | SELF | none | `id`, `role`, `display_name`, `lang`, consent version and date; for workers, `verified` |
| `PATCH /me` | SELF | `display_name`, `lang` | 200 `me`. A health worker who changes their name needs verifying again (T5) |
| `POST /me/export` | SELF | `pin` | 200 a JSON file of everything held about the caller: for a patient, every record table; for a worker, their profile, shares and the entries they wrote (as ids and dates). The PIN again, as for a deletion, since a session may be left open on a shared phone and the file leaves the app (review TB-R17, decision MC14; it was `GET` with no input until then): 401 `invalid_pin`, counted toward the number's lockout; 429 while locked; 401 `code_needed` from the third lockout (T24) |
| `POST /me/delete` | SELF | `pin` | 204; deletes the account, the record, shares and sessions (T15) |
| `GET /health` | PUBLIC | none | 200 `{"ok": true}`, for `post-deploy-check` |

The role is never chosen at log-in (13.14): it comes from the account.

**The patient's own record** (all `PATIENT`)

| Method and path | Input | Output |
|---|---|---|
| `GET /care` | none | Everything the page shows first: stage and progress, today's doses, reminder, next visit, today's feeling (with `flagged`), the newest missed day without a reason, the last 6 weights, questions, household, shares. *As built in phase C:* also `today` (Manila's date), `treatment_start_on`, `planned_months`, `feeling_last` and `weight_first` (B2); `stage` is null until one is set (D3); no reminder (B3) and no shares (phase D) |
| `GET /care/month?m=YYYY-MM` | month | Each day: `due`, `taken`, state (`taken`, `missed`, `today`, `none`) |
| `GET /care/records?kind=visits\|results\|medicines&before=` | kind, cursor | A page of entries, newest first, with author role |
| `PUT /care/doses/{timeId}` | `dose_on` (optional: the day the page shows) | 200 `taken_at`. Marks **today's** dose; 409 if already marked; 409 `day_changed`, with nothing written, if `dose_on` isn't today (G2-10); 404 if the time isn't the caller's or isn't due today |
| `DELETE /care/doses/{timeId}` | `dose_on` (optional, as for PUT) | 204. Undo for today only; 409 `day_changed` as for PUT |
| `POST /care/medicines` | `name`, `amount`, `note`, `times` (`HH:MM`, 1 to 6), `starts_on` (today or later; optional, today by default: B5) | 201; 422 if back-dated. Allowed only if decision 4 lets patients add medicines. 422 `medicines: too_many` past 20 medicines not yet ended, or 20 added in 24 hours; a health worker's route shares the caps (`RECORD_CAPS`, review TB-R6) |
| `POST /care/medicines/{id}/end` | `ends_on` (today or later) | 200; 422 if back-dated. Only for a medicine the patient entered (decision 4) |
| `POST /care/stage` | `stage` | 201, effective today. Allowed only if decision 4 lets patients change the stage (13.16). Never `done`: "Treatment completed" is a health worker's to record (MC26), so a patient's is 422 `stage: invalid`, and My care's sheet offers the other four. Nor off it: while the stage in force today is `done`, whoever set it, a patient's change is 409 `treatment_completed`, with nothing written (MC37) |
| `POST /care/consultations` | `seen_on`, `place`, `seen_by`, `notes`, `next_visit_on` | 201 |
| `POST /care/results` | `result_on`, `kind`, `text` | 201 |
| `POST /care/{consultations\|results\|questions}/{id}/retract` | none | 200. Only the author retracts: 404 for anyone else's entry, a health worker's note in the patient's own record included; 409 `already_retracted` the second time. A question with an answer stays: 409 `already_answered`, since the answer is the health worker's entry (T15). Retracting the visit that set the next visit (B7) moves the next visit in the same batch: to the next date of the newest other live visit that has one, if that's today or later, or else to none. A next visit set another way stays |
| `PUT /care/next-visit` | `on`, `place`, `place_id`, or `null` | 200 |
| `PUT /care/reminder` | `on`, `time` | 200 (stored only: 13.18). *Not built in phase C (N5, B3): the page has no reminder row* |
| `POST /care/feelings` | `items` (from the list; `fine` only alone), `note` | 201 `flagged`. Always about today. 422 `feelings: too_many` past 20 saves in a day, and the day's last save stays (`RECORD_CAPS`, review TB-R6) |
| `POST /care/missed-reasons` | `missed_on`, `reason` | 201; 422 unless `missed_on` is a missed day in the last 7 |
| `POST /care/weights` | `kg` (one decimal) | 201, for today; 422 outside 2 to 300 |
| `POST /care/questions` | `text` | 201 |
| `PUT /care/household` | `total`, `under_5`, `checked` | 200; 422 `more_than_total` when `under_5 > total`. Never lowered silently |
| `POST /care/shares/preview` | `worker_code` | 200 the worker's display name and facility, so the patient sees who it is first; 404 otherwise |
| `POST /care/shares` | `worker_code` | 201 the share. Only to a verified, active worker |
| `DELETE /care/shares/{shareId}` | none | 204. Stop sharing, at once |
| `POST /care/patient-code` | none | 201 `code`, `expires_at`. One use, 10 minutes; a new one replaces the last |

**The health worker's view**

| Method and path | Access | Input | Output |
|---|---|---|---|
| `GET /worker` | WORKER or WORKER_NEW | none | `verified`, facility; `share_code` only once verified |
| `POST /worker/share-code` | WORKER | none | 200 a new `share_code`; the old one stops working |
| `GET /worker/patients` | WORKER | none | Each shared patient: id, display name, stage and month, the last 7 days' states, `status`, `reasons`; counts per filter |
| `POST /worker/patients` | WORKER | `patient_code` | 201 the patient's id. Redeems a patient's one-time code and creates the share |
| `GET /worker/patients/{pid}` | SHARED | none | The record as the design's detail shows it, each consultation and medicine with who added it (`author_role`, `entered_by_role`; MC37). Audited as `record_viewed` |
| `DELETE /worker/patients/{pid}` | SHARED | none | 204. The worker ends the share |
| `POST /worker/patients/{pid}/notes` | SHARED | `notes`, `next_visit_on` | 201 (a consultation by a worker, dated today) |
| `POST /worker/patients/{pid}/notes/{id}/retract` | SHARED, and `id` is a note this worker wrote | none | 200. As the patient's retract: 404 for any other entry, another worker's note or the patient's own visit included; 409 `already_retracted` the second time; a next visit the note set moves (B7). Audited as `entry_retracted` |
| `POST /worker/patients/{pid}/stage` | SHARED | `stage` | 201, effective today |
| `POST /worker/patients/{pid}/check-ins` | SHARED | `how`, `agreed` | 201, with the new `status` |
| `POST /worker/patients/{pid}/questions/{qid}/answer` | SHARED, and `qid` is that patient's | `answer` | 200; 409 if already answered |
| `POST /worker/patients/{pid}/medicines` | SHARED (decision 4) | as the patient's | 201 |
| `POST /worker/patients/{pid}/medicines/{mid}/end` | SHARED, and `mid` is that patient's | `ends_on` (today or later) | 200; 422 if back-dated |

*As built in phase D (D4 to D6):*
- **The patient's sharing:** a preview or share answers 404 for any code with no verified, active worker, and 422 for what can't be a code. A share already live answers 200, a new one 201. Stop sharing is 409 if already stopped and 404 for any other id. `GET /care` gains `shares`, newest first, with `since`.
- **The patient's code** is `TBPH-XXXX-XXXX`, one use, for 10 minutes (DB8).
- **The list** is in the order check, ok, new, done, then name, with counts for all, check, feel and ok (DB19). Each load writes one `record_viewed` row with no patient and the target `workers:{id}` (DB13).
- **A redeem:** a wrong, expired or used code is the same 404. The 5th failure in a row locks redeeming for an hour (429), and a share that already exists answers 200 (DB5).
- **The record:** 14 days, the summary, today's doses and the groups. Feelings and weights show the newest 5 and the other lists the newest 50; retracted entries are left out (DB20). It writes `record_viewed` with the patient.
- **The writes:** a note is a consultation dated today, by the worker's name (DB11). A check-in answers with the new `status`, `open` and `reasons` (DB14). An answer is once (409 `already_answered`; 404 if the question was taken back). Every write is audited in its batch (DB13).
- **API only, with no page control yet (DB21):** a worker's medicines (add, and end any), ending a share (`DELETE /worker/patients/{pid}`) and `POST /worker/share-code`. See 13.35.
- `GET /admin/workers` gains `live_shares`, a number.

*As built for correcting an entry (MC20):*
- **A health worker's own note:** `POST /worker/patients/{pid}/notes/{id}/retract` is the patient's retract (`worker/db/care.ts` `retract`) with two more statements first in its batch: the share check (review TB-R22) and the `entry_retracted` row, written only on the retract's own condition, so a 404, a 409 or a race writes none. The worker's export lists it as `consultation_retracted`.
- **`mine`:** `GET /worker/patients/{pid}` gives each consultation `mine`, true on the caller's own notes, which is the page's switch for Remove. It never says which health worker wrote a note: `author_role` (MC37) says only whether the patient or a health worker added it.
- **The patient's retracts** are unchanged and still not audited (B9).

**Admin** (all `ADMIN`)

| Method and path | Input | Output |
|---|---|---|
| `POST /admin/invitations` | `phone`, `facility_id` | 201 the code, **shown once**, and `expires_at` |
| `GET /admin/invitations` | none | Invitations without codes |
| `POST /admin/invitations/{id}/revoke` | none | 200 |
| `GET /admin/workers` | none | Name, facility, verified, suspended, and the **number** of live shares only |
| `POST /admin/workers/{uid}/verify` | `note` (how it was checked), `display_name` (the name the admin checked, as `GET /admin/workers` showed it) | 200; 409 `name_changed` if the worker renamed since, with no change and no audit row (review TB-R9) |
| `POST /admin/workers/{uid}/suspend` | `note` | 200; ends the worker's sessions; their patients' shares stop answering at once |
| `POST /admin/allowlist` and `POST /admin/allowlist/remove` | `phone`, `label` | 200. **Alpha only**: production answers 404 |
| `POST /admin/accounts/erase` | `phone` | 200 `id`, `role`. Deletes a patient's or a health worker's account as its own deletion would (T15), with the admin named in the audit rows. 403 `wrong_role` for an admin's number, the caller's own included, and 404 for a number with no account; neither deletes anything. The allow-list stays as it is. **Alpha only**: production answers 404, and a production admin erase waits for the DPO (decision 5; review TB-R14) |

The first admin isn't made through sign-up. A one-time seed command, run by the owner, creates it (RUNBOOK section 3).

### 5.4 Rate limits

- **Codes:** sign-up and reset codes, 3 per number per hour and 5 a day. Log-in codes (from the third lockout, T24) have a cap of their own, 3 per number an hour, so a stranger who uses up a number's day can't keep its owner out for longer than an hour (the lead, 23 Nov 2026). 20 per IP an hour; a daily cap on sign-up and reset codes (T19).
  - *Log-in codes and the daily cap (review TB-R5, decision MC13):* a log-in code neither counts toward the daily cap nor waits for it, so a cap kept full can't keep a locked-out owner from logging in. It is made only for a number that has an account and whose log-in needs a code now (from its third lockout); for any other number `POST /auth/code` makes none, writes no send and still answers 202 (T20). There is no cap on log-in codes across numbers. The per-number limits are their bound: a number reaches the code step only after 15 wrong PINs, and then gets at most 3 log-in codes an hour. The per-client limit (MC11) slows one client, but a client holding a /56 or a /48 can spread its requests over many /64s (below).
- **PIN tries:** 5 wrong tries lock that number for 15 minutes; each later lockout doubles the time, up to 1 hour. After the third lockout, the next log-in needs the PIN **and** a new SMS code (in the alpha, the test code). The real owner is never locked out for longer than an hour, and a guesser can't go on without the SMS (T24). Unknown numbers lock the same way, so a lock reveals nothing.
- **Sharing codes:** 10 previews or redeems an hour per account; 5 failed redeems lock redeeming for an hour.
  - *As built in phase D (D2, D4):* the counts live in 0006's `share_tries` (DB7). Each lookup is counted before the code is checked, in one statement, and an answer over the limit is 429 `too_many` with `Retry-After`.
- **Where the counts live:** in D1. Better Auth's own limits are per IP and path, in memory by default [S27], and Cloudflare's rate-limit binding is approximate and per location [S20]. Both stay as an outer layer only. Better Auth must read the client IP from `cf-connecting-ip` [S24].
  - *As built (review TB-R4, decision MC11):* the outer layer is the binding `AUTH_LIMIT` (`scripts/care-config.mjs`). The five public auth routes (POST `/auth/code`, `/auth/signup`, `/auth/login`, `/auth/reset-pin` and `/auth/admin-setup`) take 60 requests a minute per connecting address; an IPv6 address counts by its /64 (G1-2), and an IPv4-mapped one as its IPv4 address. The router counts them after the kill switch and the origin check, before it reads the body. Past the limit, it answers 429 `rate_limited` with `Retry-After: 60`. The address goes to the binding only; the Worker neither stores nor logs it. A config without the binding is refused (`auth_limit_missing`, T18). If the binding itself fails, the request goes on under the per-number limits above, with one log line (T10). A client holding a /56 or a /48 can still spread its requests over many /64s; the per-number limits stay their bound (`worker/guard.ts`, `worker/codes.ts`).

### 5.5 How the rules are enforced

1. **One route table.** Each route is declared with its method, path, access rule and handler. The router refuses to start if a route has no rule.
2. **One middleware order:** origin check, then size and type, then session (from D1), then role and status, then consent (patients), then the share check (`SHARED`).
3. **A `PatientScope`.** The share check, or the session for `PATIENT`, returns a `PatientScope` value: a TypeScript type that only `access.ts` can create. Every query in `worker/db/` on a record table takes a `PatientScope`, not a bare id, so a handler can't reach a record without the check.
4. **Child ids are scoped:** every query by a child id also has `AND patient_id = ?`. A question, medicine or share of another patient is a 404.
5. **404 for anything not shared,** so ids can't be probed for existence.

*As built in phase D (D3):* the router runs the share step after the session check, with the path's `{pid}`. That step is `shareScope` in `worker/access.ts`, the second and last maker of a `PatientScope`, and `compile()` refuses a `SHARED` route without `{pid}`. `tests/unit/care/scope-types.test.ts` checks that nothing else can make one.

### 5.6 Reads within the free plan's limits

`GET /worker/patients` makes one `db.batch()` of about six statements. Each selects across all of the worker's shared patients at once (`WHERE patient_id IN (SELECT patient_id FROM shares WHERE worker_id = ? AND revoked_at IS NULL)`) for the dates the rule needs. The rule then runs in memory. A batch counts as one query against the 50-per-request limit [S14], and the indexes in section 3 keep rows read low.

## 6. The pages, the sheet and the QR code

### 6.1 Pages

- **Islands like the rest of the site:** three Preact islands (Account, MyCare, Patients) ported from the preview's `renderVals()` classes, as PLAN section 3 ports the other pages. Copy is in the typed EN/FIL dictionaries, with FIL-REVIEW and REVIEW flags.
- **States:** loading (skeleton), failed (message and Try again) and empty are real states, as designed. The preview's `view` switch isn't shipped. My care's failed view, and My patients' list and record, say "check your connection" only when no answer came; for an answer that is a failure (a 5xx, the kill switch's 503) they show W30's line (G2-14).
- **On every signed-in page:** the banner "Test version: don't enter real health information." (in the alpha) and the emergency line. The banner's copy is in HANDOFF; the line is the preview's `safety` string. A browser test checks both on every page.
  - *As built after MC37:* My care repeats the line in the How I feel and Questions cards (not in their sheets), and shows it on its failed view. The offline page shows it after its own line.
- **`noindex` on every `/care` page,** in all builds.
- **My patients keeps the record and each sheet on their patient (G2-6):**
  - On a wide screen, the record the page opened by itself stays open, by the patient's id, while that patient is in the list, whatever a reload, a re-sort or a chip does. Only once they've left the list (DB22) does the first row open. A phone still opens on the list.
  - Each record sheet (a note, the stage, a check-in, an answer, a note's Remove) is bound to the patient it was opened for, and shows their name as its first line, with no label, read with the sheet's title.
  - Its write goes to that patient only. If they've left the list, nothing is sent and the sheet closes, as SHARED's 404 closes it: refused, never redirected to another patient.
- **My care on a new Manila day (G2-10):**
  - The page notes the device's Manila date when it asks for the record. Back into view or in focus on a later date, it loads the record again, with the month and the records on show; on the same day it still asks nothing (T12). It never compares the device's date with the record's `today`.
  - Mark and Undo pressed on a later date send nothing: the new day loads first, and focus goes to the dose's control as the new day shows it.
  - Mark and Undo send the day the page shows as `dose_on`. A phone whose clock is behind the server's gets 409 `day_changed`, and the page loads the new day.
  - With a sheet open, a new day that doesn't load (no answer, a 5xx) leaves the page and the sheet as they were, with what was typed; the page asks again once the sheet has closed.
- **Who added each medicine and visit (MC37):** its date or times line ends with "Added by you" or "Added by your health worker" in My care, and "Added by the patient" or "Added by a health worker" in My patients. Other entries don't say.
- **Correcting an entry (MC20):**
  - In My care, Remove shows on the patient's own visits and results (`author_role` patient) and on each unanswered question; in My patients, on the health worker's own notes (`mine`). Each is described by its row's date line and title, without who added it (MC37).
  - It opens a confirmation sheet, with no PIN: W77 (W80 for a note) as the title, the entry as its row shows it, W78 and W79 (W81), then Cancel and Remove.
  - Taken back, or gone already (404, 409): the row leaves at once, the sheet closes, the page reloads, and focus goes to the list's Add (Add a question, Add a note). With the sheet closed before the answer came, focus lost with the row goes there once the page has reloaded, and focus the person has moved on stays. A 401 signs out, a 403 reloads, and anything else keeps the sheet open with W2.

### 6.2 The sheet

`tbph-sheet.js` and the repo's `BottomSheet` (`src/ui/controls.tsx`, with `src/lib/sheet.ts`) do mostly the same job. The plan is one sheet component, not two.

| Behaviour | `tbph-sheet.js` (design v3) | `BottomSheet` today | Plan |
|---|---|---|---|
| Head | Cancel, centred title, Save (primary) | Title, count line, Done | Add a `form` layout: Cancel, title, Save. Keep the `filters` layout as it is |
| Phones | Bottom sheet with a grabber | Same | Same |
| From 720px | Centred card, at most 520px wide, scale and fade, no grabber, no drag | Bottom sheet at every width | Add the centred card for the `form` layout. The Filters sheet keeps its behaviour |
| Drag | Pointer events; closes on a flick over 0.45 px/ms or past 40% of the height; soft resistance when pulled up | Touch events; one finger; closes when the projected rest passes 90px (`closesOnRelease`); **no rubber band upward** (V23) | Keep the repo's tested physics for every sheet. The design's upward resistance contradicts V23 (13.6) |
| Close | Escape, scrim, swipe, Cancel | Escape, scrim, swipe, Done, Android Back (`CloseWatcher`) | Keep the repo's set, plus Cancel |
| Focus | Focuses the dialog or `[data-autofocus]`; traps Tab; returns focus | Focuses the heading; traps Tab; makes the page `inert`; returns focus | Keep the repo's; add `data-autofocus` for forms that should start in a field |
| Scroll lock | `html` overflow | `body` overflow | Keep the repo's |
| Saving | n/a (the preview saves locally) | n/a | Save is a submit button in a `<form>`, so Enter works. A busy state while the API answers. On an error the sheet stays open with what was typed and a `role="alert"` line |

**The independent check's two fixes, carried over:**
1. **A long sheet must scroll.** The repo's `.sheet-body` is a grid with `flex: 1` and `overflow-y: auto`, but no `min-height: 0` and no `grid-auto-rows: max-content`. The How I feel list could be squeezed exactly as the check found. Add both. This also touches the public Filters sheet, so it ships as its own public release (2.5). A browser test opens How I feel at 390 by 640 and 320 by 568 and scrolls to "Blurred vision" and "Something else" (the flagged choices are near the end).
2. **A sheet opened while the last one is closing must show.** `tbph-sheet.js` clears a leftover `data-state="closing"`. In Preact the same comes from mounting each sheet fresh (a new `key` per open) and resetting `closing` on open. A test opens a second sheet within 220 ms of closing the first: it must be visible, and the page must not stay locked.

**As built in phase C (D1, the lead's call):** two sheet components after all. My care's is `src/islands/care/FormSheet.tsx`, care-only, so the public `BottomSheet`, `ui.css` and the Filters sheet stay as they are and need no public release.
- It has the `form` layout (Cancel, title, Save in a `<form novalidate>`), a busy Save and one `role="alert"` line. It is the centred card from 45em (720px).
- It uses BottomSheet's drag (`src/lib/sheet.ts` unchanged: no upward stretch), its closes (Escape, scrim, swipe, Back), its focus handling and its scroll lock. The title takes focus; `data-autofocus` isn't used.
- The scroll fix (`min-height: 0`, `grid-auto-rows: max-content`) is in care.css's `.tb-sheet-body` only.
- Each opening has a new `key`. The page stays inert while a sheet slides out, so nothing can open another until it has gone; the browser test opens the next one as soon as the last has gone, and checks it shows, focused and empty.
- Radio lists have one Tab stop and arrow keys (the review of C6).

**Also from the design:**
- The How I feel rows show a box, empty or ticked (`.c-pickbox`), so it reads as choose-several. Choose-one sheets keep the single tick.
- The household sheet says "The number under 5 can't be more than the number of people." and doesn't change the numbers.

### 6.3 The QR code

**Generating: `qr` by Paul Miller** [S30].
- Version 0.7.2, published 28 September 2026.
- Licence "MIT OR Apache-2.0"; no dependencies.
- The README gives about 5.4 KB gzipped for the encoder. It can draw SVG, so no canvas or images are needed, and it fits the CSP's `img-src 'self'`.
- Considered:
  - `uqr` 0.1.3 (April 2026, MIT, no dependencies, encode only) [S31];
  - `lean-qr` 2.7.4 (September 2026, MIT, no dependencies) [S32];
  - `qrcode` 1.5.4, last released August 2024 with three dependencies, not chosen [S33].
- The version is pinned, like every package here.

**What the QR holds:** only the bare code (for example `TBPH-K7QM-3XRA`), never a URL. A phone's camera app then shows text instead of opening a link, and a code can't end up in browser history or a host's log.

**Scanning, on "Scan their code" only:**
- **Detector:** the browser's `BarcodeDetector` where it exists. MDN marks it experimental, with limited availability [S34]; which phones have it is unverified. Elsewhere, the same library's decoder (`qr/decode.js`, about 7.3 KB gzipped per its README [S30]), loaded only when the scanner opens.
- **No WebAssembly:** a pure JavaScript decoder needs no CSP change. The `barcode-detector` polyfill depends on `zxing-wasm` [S35], so it isn't used.
- **The camera:** `getUserMedia` with the rear camera, only after the tap. Frames are decoded on the phone and never sent.
- **Only our format is accepted.** Anything else, a URL included, is ignored with "That isn't a TB PH code."
- **The typed code** is always there as well.
- **Headers:** today's `Permissions-Policy` has `camera=()`, which blocks the camera everywhere (`src/lib/headers.ts`). `/care/patients` and `/fil/care/patients` need `camera=(self)`, and every other page keeps `camera=()`. Whether `_headers` can replace a header for one path on Workers is unverified, so the deployed value is checked by `post-deploy-check`.

*As built in phase D (D11; DQ1, the lead):*
- `qr@0.7.2` is exact in the root `dependencies`. It was resolved with `--before=2026-11-09` and `--ignore-scripts`, from registry.npmjs.org with an integrity hash, no install script and no dependencies. The lockfile change is the two `qr` entries only. `npm ci --ignore-scripts` and `npm audit` ran through the guard.
- **My QR code** (My care): the code from `POST /care/patient-code` as a QR and as text, with qrNote and "It works once, for 10 minutes." (MC8). While the sheet is open, a new code comes a minute before the old one expires (DB8). The QR is one SVG path that Preact sets as an attribute (`src/lib/care/qr.ts`), and the encoder loads when the sheet opens.
- **Scan their code** (My patients, `Scanner.tsx`): the browser's `BarcodeDetector` where it exists, and otherwise the same package's own (`qr/decode.js` exports a `BarcodeDetector` with the native API), loaded then. Only exactly `TBPH-XXXX-XXXX` counts (`src/lib/care/code.ts`); anything else shows "That isn't a TB PH code." and the camera stays on. A camera that can't start shows MC8's line, and the typed field stays.
- **Headers:** in a care build, `/care/patients` and `/fil/care/patients` have `camera=(self)`, and every other page keeps `camera=()`. `_headers` drops the inherited policy with a `! Permissions-Policy` line, which `scripts/serve-dist.mjs` reads too (DB27).
- **No QR on the health worker's card:** patients can't scan in My care, so the card shows the code as text with MC8's codeNote (DB33, the lead).
- **Budgets:** `check-budgets` counts dynamic imports too, so the lazy encoder and decoder count; My patients' pages are the heaviest at 50.9 KB gzipped of 60.

### 6.4 The service worker and the device

Today's `src/sw.ts` caches **every same-origin page** (network first) and **every other same-origin GET** (stale-while-revalidate). Left as is, it would save API answers and signed-in pages. Before any API exists:
- **Not cached:** a `NetworkOnly` route for `/api/*`, `/care*` and `/fil/care*`, registered before the page route. Workbox routes handle GET only by default, so writes already pass straight through.
- **Not precached:** `precachePages` in `src/lib/offline.ts` leaves the care pages out.
- **Offline:** a care page shows a short bilingual "My care needs a connection" page, precached, with no data in it. It ends with the emergency line (MC37).
- **Headers:** API answers send `Cache-Control: no-store`. The `/care` HTML sends it too, via `_headers`.
- **Nothing stored on the device** but `tbph-lang`. Records live only in the island's memory.
- **Log out:**
  1. The server ends the session.
  2. The cookie expires.
  3. The island drops its data.
  4. The page replaces itself with the log-in page.
  5. A `pageshow` handler re-checks the session when a page comes back from the back-forward cache, so Back after log-out can't show a record. Whether `no-store` alone keeps pages out of that cache is unverified, so the handler is the guarantee.
  6. `Clear-Site-Data: "storage"` isn't used: as I understand it, it would also remove the service worker and the public pages saved for offline use (unverified).

## 7. Threat model

### 7.1 Assets

- The patient's record: health information is sensitive personal information under RA 10173, section 3(l)(2) [S36].
- The fact that someone has TB at all: an account, a share or a health worker's patient list reveals it.
- Phone numbers, PINs, SMS codes, session cookies.
- Health worker identities and their right to see records; admin rights.
- Secrets: `AUTH_SECRET`, `PIN_PEPPER`, `CODE_HMAC_KEY`, SMS and Turnstile keys, Cloudflare API tokens.
- Backups (Time Travel) and any export.

### 7.2 Actors

- Patients.
- Health workers, real, and a stranger posing as one.
- Admins (the owner in the alpha; named people at Amazing Labs later).
- People with access to Cloudflare or GitHub accounts.
- A family member or anyone else using a shared phone.
- An outside attacker on the internet.
- Someone who controls the victim's SIM or SMS.
- The SMS provider.
- Cloudflare as host and processor.

### 7.3 Trust boundaries

- **The browser and the Worker:** nothing from the browser is trusted. Ids, dates, roles and "today" are checked or set on the server.
- **The Worker and D1:** only the Worker's binding reaches D1. People with Cloudflare dashboard access can also read it directly.
- **The Worker and the SMS provider:** phone numbers and codes leave Cloudflare here.
- **Health workers and patients:** a share is the only bridge.
- **The alpha and production:** separate Workers, databases, secrets and tokens. Nothing crosses.

### 7.4 Threats, mitigations and tests

**T1. SMS code theft and SIM swap.**
- The risk: someone with the patient's SMS takes over the account.
- Mitigations:
  - SMS is used only at sign-up and PIN reset, never for daily log-in.
  - Codes have 6 digits, last 5 minutes, and allow 3 tries. These are the phone plugin's defaults (`expiresIn` 300, `allowedAttempts` 3) [S23], kept.
  - A PIN reset ends every session and is audited.
  - A health worker's reset needs an admin's re-verification before their shares answer again.
  - The privacy notice says SMS can be intercepted.
- Residual risk: a SIM swap gives a patient's record to the attacker. That is the price of decision 1's method, and the alternative, an emailed code, has its own takeover risk.
- Test: code expiry and attempt limits; a reset ends all sessions; a reset worker's `SHARED` routes answer 404 until re-verified.

**T2. PIN guessing and lockout.**
- The risk: a 6-digit PIN has a million values.
- Mitigations:
  - **Online:** the per-number lockout in 5.4, the same for unknown numbers, one generic error, and the same response path for wrong numbers and wrong PINs. A list of the most common PINs (`123456`, `000000`, repeated and sequential digits) is refused at sign-up.
  - **Offline, if D1 leaks:** hashing alone doesn't protect a million values. The PIN is first HMACed with `PIN_PEPPER`, a Worker secret that is never in D1 or its backups, then hashed with scrypt (`worker/pin.ts`), through the library's `emailAndPassword.password` option. A copy of the database alone then can't be searched.
  - **The scrypt cost** (the lead, 23 Nov 2026, after the phase B spike). Each stored hash carries its cost and is checked at that cost, so the cost can change without breaking older hashes. The `PIN_COST` setting picks it:
    - the alpha: N=1024, r=8, p=1, about 6 ms a log-in. The pepper and made-up data make that enough there.
    - production: the library's default, N=16384, r=16, p=1, on Workers Paid. The settings check refuses production with the alpha's cost.
- The library's default minimum password length is 8 [S28], so it is set to 6 and the PIN is checked as exactly 6 digits.
- Accepted (the lead, 23 Nov 2026): a right PIN clears the number's record, and with it any wrong tries counted at that same moment. While an attacker's tries are in flight during the owner's own log-in, that gains the attacker at most 4 more checks.
- Test: the 6th wrong try is refused even with the right PIN; tries sent at the same moment have at most 5 PINs checked; after the third lockout a log-in needs a code too; the lock is per number, not per IP; unknown numbers behave the same; a hash in D1 doesn't verify without the pepper; production with the alpha's cost doesn't start.

**T3. Session theft.**
- Mitigations:
  - Cookies as in 5.1.
  - Sessions are kept server-side and expire. The proposed defaults go under decision 1: patients 14 days idle and 30 days at most; health workers 8 hours idle and 7 days at most; admins 1 hour, both idle and at most (the lead, 23 Nov 2026). The library has one lifetime and no cap, so these are our own check (`worker/sessions.ts`), on the session as it stood before the request.
  - Log out and "log out everywhere" end sessions on the server.
  - The strict CSP is the main defence against stealing through script.
- Settled in phase B (the lead, 23 Nov 2026): the library stores session tokens as-is, and that is accepted. A copy of D1 alone gets 401, since the cookie must also be signed with `BETTER_AUTH_SECRET`. If D1 and `BETTER_AUTH_SECRET` both leak, the breach runbook ends every session and rotates the secret.
- Test: cookie attributes; a cookie replayed after log-out gets 401; sessions expire at each role's idle and absolute limits.

**T4. One patient's record reached through another's id (IDOR).**
- Mitigation: section 5.5.
- Test: the access matrix (8.3) tries every route as every kind of caller, with ids of other patients, other questions and other shares.

**T5. A fake health worker (decision 2).**
- Mitigations:
  - Invitation only. The code is tied to one phone number, single use, and lasts 7 days.
  - The admin verifies the worker through a channel the worker doesn't control, such as the facility's own number from the PhilHealth list (decision 2). The admin records how it was checked, but no ID numbers.
  - An unverified worker has no share code and can't redeem codes.
  - Before sharing, the patient sees the worker's name and facility.
  - Suspension ends access at once.
  - A verified worker who changes their name goes back to unverified, audited (`name_changed`), until an admin verifies them again, as after a PIN reset (T1; the lead, 23 Nov 2026).
- Test: unverified and suspended workers get 404 on `SHARED` routes and can't redeem; an invitation used for another number fails.

**T6. Guessing or reusing a sharing code.**
- **Patient codes:** 8 characters from a 30-character alphabet without look-alikes (about 6.6 × 10^11 values), one use, 10 minutes, stored as HMACs. Only verified workers redeem them, rate limited (5.4). The patient sees the new share at once and can stop it.
  - This replaces the preview's permanent code ("Made once"): 13.12.
- **Worker codes:** the same format; the worker can replace theirs. Guessing one only lets a patient share their own record with that worker, and the preview step (a name and facility) is rate limited against enumeration.
- Test: an expired or used code fails; a code guessed after 5 failures is refused; codes in D1 are not the codes shown.

**T7. QR abuse.** Section 6.3: a bare code only, our format only, no URLs, the camera only on one page and only after a tap, frames never leave the phone. A QR held up to the scanner can't inject anything: the decoded text is only matched against the pattern.
- Test: URLs, long text and control characters in a QR are refused; the camera permission is asked only on Scan.

**T8. Cross-site request forgery.**
- Mitigations: `SameSite=Strict`; the origin check on every write; JSON only; no CORS. Better Auth also checks `Origin` against trusted origins [S26].
- Test: a form post and a `fetch` from another origin are refused; a write with no `Origin` is refused.

**T9. Script injection through notes, questions and answers.**
- Mitigations:
  - Free text is always rendered as text. Preact escapes it, and `dangerouslySetInnerHTML` and `innerHTML` are banned in care code by a build check.
  - The site's CSP already allows scripts only from our origin and hashed inline scripts (`astro.config.mjs`).
  - The API answers only JSON with `nosniff`.
  - Lengths are capped (section 3).
- Test: payloads such as `<img src=x onerror=…>` and `</script>` render literally on both sides; no CSP violation is reported.

**T10. Health data in logs, URLs or analytics.**
- Mitigations:
  - No analytics, as today.
  - New Workers have logging on by default, at a sampling rate of 1 [S21]. The configs set invocation logs off (`invocation_logs = false`).
  - The Worker logs only an allow-listed line per error: route id, status, error code, request id. It never logs a body, header, phone number or record value.
  - URLs carry only random ids (5.1).
  - `Referrer-Policy: no-referrer` on the API.
- Test: the API suite runs with a capturing logger and fails if any logged line contains a phone number, a PIN, a code or any value from the synthetic fixtures; a lint rule allows `console` only in the logger.

**T11. The service worker saving signed-in data.**
- Mitigation: section 6.4.
- Test: after a signed-in session, Cache Storage has no key under `/api` or `/care`; offline, `/care` shows the needs-a-connection page.

**T12. A shared phone and logging out.**
- Mitigations:
  - "Log out" is on every signed-in page. The account page also has "Log out everywhere", which asks for the PIN and ends every session of the account (decision MC17; review TB-R13).
  - The idle timeouts in T3, which now clear the screen too (review TB-R18). A signed-in page (My care, My patients, the account page) notes when the API last gave it an answer that shows a live session: a success, or a 403, 404, 409 or 422, which the API gives only after reading the session, from a route that doesn't end it. Once the role's idle limit, less the library's 5-minute refresh interval, has passed since then, it shows its own signed-out state, as on a 401: on a timer, when it comes back into view or takes focus, and when the browser restores it from memory. It asks the server nothing, since any request could keep the session alive, and it clears no later than the server ends the session. Only a return on a new Manila day asks, once the check has left My care signed in: then a person is there, and the record loads again (G2-10). My QR code asks for no new code while the page is out of view. The absolute limits count from the session's start, which a page knows only when it saw it: the account page, after its own log-in or sign-up, clears by them too, with the same margin. Elsewhere they stay the server's.
  - Nothing is stored on the device (6.4); the back-forward cache is handled (6.4).
  - Nothing typed stays on the account page: the log-in form forgets its fields with the session, and a sheet that asks for the PIN again (download, delete, log out everywhere) forgets it when it closes and when the session ends.
  - No sheet outlives the session: however the account page signs out (Log out, even one answered after a sheet opened; a 401 from any request, a restore that finds no session among them; the idle limit; Log out everywhere; the deletion), an open sheet closes at once, so the next log-in opens with none. My care's open sheet closes too whenever it signs out, on a 403 whose `GET /me` then answers 401 as on any 401.
  - The PIN field keeps the design's `autocomplete` so password managers work. A browser that saves the PIN on a shared phone is a residual risk, said in the privacy notice.
- Test: log out, then Back: no record is shown; localStorage, sessionStorage and IndexedDB hold only `tbph-lang`. A page left open past its role's idle limit shows no record, and asks the server nothing.

**T13. Backups.**
- Time Travel keeps 7 days (free) or 30 (paid) [S15]. A restore overwrites the database in place [S15], which brings back accounts deleted and shares stopped after the restore point. The RUNBOOK's restore re-applies them (RUNBOOK section 6).
- Exports (`wrangler d1 export`) are full copies of health data [S16]. In production they're made only for a restore or a handover, encrypted, kept off personal machines and deleted after use. The alpha needs no backups: its data is made up and disposable.
- Test: a restore drill on the alpha (RUNBOOK section 6).

**T14. Admin and account access.**
- Anyone who can open the Cloudflare account can read D1 directly, so Cloudflare membership counts as access to every record.
- Mitigations:
  - Named people only, with two-factor sign-in and the least access each needs (build plan section 9).
  - API tokens per environment, with only the permissions the deploy needs.
  - The app's admin role has no record routes.
  - The RUNBOOK lists who holds what.
- Test: the access matrix shows `ADMIN` gets 404 or 403 on every record route; the RUNBOOK's access list is reviewed at the handover.

**T15. The data subject's rights (RA 10173, sections 16 and 18 [S36]).**
- **To be informed:** the privacy notice and consent wording (decision 5), with the version and time stored (`consents`).
- **Access and portability:** `POST /me/export`, with the PIN again (review TB-R17), a JSON file in a commonly used format (section 18 [S36]). The download sheet says the file stays on the device after log-out (W73, MC14).
- **Correction:** a patient removes their own visits, results and unanswered questions in My care, with a confirmation, and enters them again (5.3, 6.1; MC20). A retracted entry leaves every view and stays in the download (3.1). A question a health worker has answered can't be retracted, since the answer is the health worker's entry. A health worker removes their own notes in My patients while the record is shared with them, audited. For a check-in, an answer or a note once sharing has stopped, the patient asks the DPO (RUNBOOK 8). 13.41 lists what can't be retracted.
- **Deletion and withdrawal:**
  - Withdrawing consent and deleting the account are one action. The record can't be kept without consent, and the app offers the export first.
  - It deletes every row of the record (`ON DELETE CASCADE`), the shares and the sessions.
  - Audit rows keep only random ids, which no longer point to anyone.
- **Requests by email** go to the DPO (decision 5), within a time the owner sets.
- Test: the export holds every record table's rows for the caller and none of anyone else's. Deletion leaves no row with the patient's id in any table except `audit_log`. The test lists the tables from the schema, so a new table can't be forgotten.

**T16. Breach notification.**
- RA 10173 section 20(f) requires prompt notice to the National Privacy Commission and the people affected when sensitive personal information may have been taken and there's a real risk of serious harm [S36].
- The rules say within 72 hours of knowing (unverified: the IRR and NPC Circular 16-03 refused automated fetch [S37, S38]; secondary sources agree). They also mention a full report within 5 days and a lower bar when 100 or more people are affected (unverified).
- The RUNBOOK's section 7 has the steps. Production needs a named breach response team and DPO first (decision 5).
- Test: a breach drill on the alpha (made-up data) before production.

**T17. Under-18s (decision 6).**
- Proposed: adults only in version 1, with an "I am 18 or older" tick and no birth date. A guardian flow waits for advice.
- The Act doesn't set an age for consent, and how the NPC treats minors' consent wasn't checked (unverified).
- Residual risk: the tick is self-declared.

**T18. Real data in the alpha, and the "Test version" banner.**
- Mitigations:
  - Closed sign-up from an allow-list of made-up numbers.
  - The alpha never sends SMS: a fixed test code, a Worker secret, works only for allow-listed numbers. A made-up number that happens to be real is never contacted.
  - The test code is the same for every tester, so in the alpha it never resets the PIN of an account that has one (review TB-R2, decision MC12). What it still allows: another tester could sign up first on a listed number that has no account yet (RUNBOOK 3, step 15).
  - Testers are told in writing to use made-up names and records.
  - The banner is on every signed-in page.
  - `ENVIRONMENT=alpha` is set in the alpha's config. The Worker refuses to start in production with a test code or allow-list set, and refuses to start as the alpha without them. Only the alpha's pages carry the banner.
  - Production also refuses to start while the consent version in force is a draft's (`consent_draft`; decisions MC6 and MC7), checked after every other setting. A draft's version starts with `care-draft-`, today `care-draft-1`, and the final version never does (the lead's rule). Decision 5's final wording comes with a version of its own.
  - The alpha database is wiped on a schedule (a cron job) and at the handover. Nothing is copied from it to production.
  - If real data is found, it is deleted and handled as an incident (RUNBOOK section 9).
- Test: the banner test (6.1); production config with a test code, or on the draft consent version, fails to start; the test code fails for a number off the list.

**T19. SMS abuse and cost.**
- The risk: attackers trigger codes to many numbers (SMS pumping), costing money.
- Mitigations: Philippine mobile numbers only (`+639` and 9 digits); the per-number, per-IP and daily caps in 5.4; Turnstile on code requests if approved (N3); an alert to the owner when the daily cap is reached.
- Test: a non-Philippine number is refused before any send; caps hold.

**T20. Finding out who has an account.**
- Mitigation: one reply for code requests, log-ins and locks, whether or not the number exists.
- Test: replies for known and unknown numbers are byte-identical.

**T21. Running out of free requests.**
- On the free plan, requests past the daily limit get a 429 [S5]. Static pages don't run the Worker, so the public site is unaffected; My care stops until midnight UTC [S11].
- Mitigation: Workers Paid for production (2.3).
- Test: none; the limit is watched in Cloudflare's metrics.

**T22. Dependencies.**
- Mitigations: exact versions, as the repo does; `npm audit` locally; few packages. Better Auth's newest release (1.7.25) is from 14 November 2026 [S29], so phase B pins a release that is at least two weeks old.
- Test: the existing `npm audit` step.

**T23. Health workers seeing more than they need.**
- A share shows the whole record. The patient is told what a health worker will see before sharing.
- Every view is audited. The patient's sharing list could show "last viewed" (a design question, not in version 1).

**T24. Locking someone out on purpose.**
- The risk: anyone who knows a patient's number can type wrong PINs to lock the account, or make it ask for SMS codes, which cost money.
- Mitigations:
  - A lock lasts at most an hour (5.4). After the third, the owner logs in with the PIN plus an SMS code, never a forced reset.
  - Per-IP limits slow one attacker trying many numbers.
  - The next successful log-in shows "There were {n} wrong PIN tries since you last logged in."
  - The SMS caps (T19) bound the cost. Log-in codes are outside the daily cap, so filling it can't keep the owner out; one is made only for a number with an account at its code step, which takes 15 wrong PINs to reach, and a number gets at most 3 an hour. Those per-number limits stay their bound, since a client holding a /56 or a /48 can spread its requests over many /64s (5.4; review TB-R5).
- Test: after three lockouts the right PIN plus a code logs in; no lock lasts over an hour.

**T25. A phone number given to someone else.**
- The risk: carriers may reassign a number some time after a prepaid SIM is deactivated (unverified). The new holder could then reset the PIN by SMS and open the old owner's record.
- Mitigations:
  - Retention deletes inactive accounts (3.4). Decision 5 should set that period shorter than the carriers' reuse period, once someone confirms it.
  - A reset on an account unused for a long time (say 6 months) shows the new holder no record until a health worker who shares it confirms, or, with no share, starts an empty record. This is a proposal for decision 1.
  - The privacy notice asks people to delete their account, or change the number in it, before giving up a SIM.
- Test: a reset after the inactivity period opens an empty or held record, as decided.

**T26. Processors, and where the data is kept.** (Added by the lead.)
- The risk: Cloudflare (Workers, D1, logs) and the SMS provider handle the records or phone numbers on the owner's behalf, and their servers may be outside the Philippines. Under RA 10173 the owner, as the controller, stays answerable for what processors do with the data, including data sent abroad (sections 14 and 21 [S36]; the exact duties to be confirmed by the DPO).
- Mitigations:
  - A written processing agreement, or the provider's data processing terms, for each processor, kept with the privacy records (decision 5).
  - The privacy notice names each processor and says the data may be kept outside the Philippines.
  - D1 is created with a location hint near the Philippines, if one is offered (which hints exist is unverified), and the choice is recorded in the RUNBOOK.
  - The SMS provider receives only a phone number and a code, never record data.
- Test: none in code; the handover checklist (9.3) confirms each agreement is in place before the first real patient.

## 8. Test plan

Every run is local, through the guard (`GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh …`), with no GitHub Actions (V21). Browser suites run file by file. Tests use synthetic data only: obviously fake names ("Sample patient 1") and allow-listed made-up numbers.

### 8.1 Unit (Vitest)

- The rule: section 4.5.
- Time: Manila dates, day ends, a day that crosses UTC midnight.
- Due and taken from history: added and ended medicines, stage changes, two doses a day.
- Validation: household (`under_5 > total` refused, not lowered), weight range, `fine` alone, medicine times, lengths.
- Codes: format, alphabet, expiry, HMAC.
- PIN rules: 6 digits, common PINs refused, pepper applied.
- Access: the `PatientScope` can't be built outside `access.ts` (a type test).

### 8.2 API (the Worker against a local D1)

- The Worker runs on the Mac with Wrangler's local mode and a throwaway local D1 (a SQLite file). No network, no Cloudflare account. The exact tool (Wrangler's local dev, or Cloudflare's Vitest integration) is chosen in phase B.
- Migrations: all six apply to an empty database. Each `CHECK` refuses a bad row. Foreign keys are on. A local export and import round-trips.
- Every route: success, validation errors (with codes), and the headers in 5.1 on every response.
- The free-plan budgets: queries per request stay in one batch, and rows read for the list are recorded for 200 synthetic patients.

### 8.3 Access matrix

- **Callers:** anonymous, patient A, patient B, a worker shared with A, a worker not shared, a worker whose share was stopped, an unverified worker, a suspended worker, an admin.
- **Routes:** every route in the route table, with A's ids, B's ids and made-up ids.
- **Expected status** for each pair, in one table in the test file.
- **A parity test** fails if the router has a route that the table doesn't, or the reverse.
- **Mismatched child ids:** another patient's question, medicine or share id with a valid `pid`.

*As built in phase D (D6):* `tests/unit/care/access-matrix.test.ts` runs every route against ten callers on the real schema. It has the parity check against `ROUTES`, mismatched child ids (404), and T8 on the new writes. A mutation check showed that it fails when an expectation is wrong.

### 8.4 Browser (Playwright, Chromium and WebKit, one worker)

- Sign up, log in, wrong PIN and lockout copy, log out, and Back after log-out.
- Patient: mark and undo a dose, each sheet, month view navigation, sharing preview and stop.
- Health worker: list filters, detail, note, stage, check-in, answer.
- Correcting an entry (MC20), `tests/e2e/care/correct.spec.ts`: where Remove shows, the sheet, Cancel, the answers (503, a dropped connection, 404, 409, 401, 403), focus after, keyboard, 390 by 640 and 320 by 568, Filipino and axe, for the patient's entries and the health worker's notes.
- Each sheet at 390 by 640 and 320 by 568: every row reachable, Save reachable (6.2).
- English and Filipino; keyboard only; focus into and out of sheets; axe on every page and open sheet.
- The banner and the emergency line on every signed-in page.
- Privacy (extends `tests/e2e/privacy.spec.ts`):
  - no cross-origin requests;
  - no phone number, code, PIN or record value in any URL;
  - Cache Storage free of `/api` and `/care`;
  - only `tbph-lang` in storage.
- Build checks: a `TBPH_CARE=false` build has no `/care` pages, no care strings and no `/api/` references; the release gate refuses `TBPH_CARE=true` for Pages.

*As built, the pages against the real Worker:* most browser tests answer `/api` from a stub (`tests/e2e/care/api.ts`). `npm run test:care-real` (`tests/e2e/care-real/`) runs the pages against `worker/index.ts` instead, with no stub and no request interception:
- It makes the alpha's care build, then runs the Worker on `wrangler dev` with a fresh local D1 and `ENVIRONMENT=local`. The Worker serves the pages and the API at one origin, as on the alpha.
- It runs over https, with a certificate made for the run: WebKit keeps no `Secure` cookie, so no `__Host-` session cookie, from a plain-http page.
- Data goes in through the API and the scripts as an admin puts it in: the seeded admin's first PIN, the allow-list, an invitation and the verification. Numbers are made-up `+6390000008NN` ones, and names hold "Sample".
- `flows.spec.ts` runs five flows in order, on Chromium (`care-real`) and WebKit (`care-real-webkit`):
  1. A patient signs up, adds a medicine, marks the dose, saves How I feel, logs out and back in.
  2. A health worker signs up with an invitation and is verified; the patient shares with the worker's code; the worker opens the record and logs a check-in.
  3. The patient downloads their data with the PIN.
  4. Log out everywhere.
  5. The patient deletes their account.
- `correct.spec.ts` runs one flow with its own patient and health worker (`+639000000803`, `+639000000804`), put in through the API: the patient removes a result typed wrong and adds it again, the health worker they share with sees only the right one and removes a note of their own, and the patient's download holds both removed entries, marked.
- Every browser context is watched as the stubbed tests' are, by the same code, the second browser in flows 2 and 4 too: no request to another origin, no private value in an address, and no CSP violation, console error (but the expected 401s) or uncaught error. Flows 1 and 2 check that the test's page keeps nothing but `tbph-lang` in storage and no cookie it can read, and flows 2 and 4 check the second browser's page the same way. At the end, the Worker's log is checked for T10, and the plain sample is rebuilt, unless the guard has stopped the run (RUNBOOK 4).

### 8.5 On the alpha (after deploys, owner-run)

- `post-deploy-check` in care mode (2.6).
- **The CPU measurement for sign-in** (the phase B gate in 2.3), read from Cloudflare's metrics for the Worker.

### 8.6 What needs a real phone

- Installing the app and opening My care from it.
- Scanning a QR on an Android phone with Chrome and on an iPhone with Safari (which detector each uses).
- The sheet's swipe, the Android Back gesture and the centred card on a tablet.
- VoiceOver and TalkBack on sheets, the month view and the stage strip.
- The reminder time picker.
- A shared phone: log out, Back, and the app switcher's snapshot.
- SMS code autofill (`autocomplete="one-time-code"`): production SMS only, with the owner's own number.
- A low-end Android phone for the patient list's speed.

## 9. Environments and the handover

### 9.1 The alpha (owner's accounts, made-up data only)

- **Where:** the TB Health Cloudflare account (Q7; my reading of V29's "personal" account, N11), as a new Worker, `tbph-care-alpha`, at its `workers.dev` address, with a new D1 database `tbph-care-alpha` on the free plan. The code is in the owner's GitHub repository, on branches.
- **What it serves:** the whole site built with `TBPH_CARE=true` and `TBPH_PRODUCTION=` (noindex), plus the API.
- **Who can sign up:** allow-listed made-up numbers; health workers by invitation from the owner as admin.
- **No SMS:** the test code (T18). Until decision 1 is answered, no SMS provider is added at all.
- **Data:** synthetic only, wiped on a schedule and at the handover. Testers get a short written brief.
- **Token and secrets:** its own token and Keychain item, its own secrets (RUNBOOK section 2).
- **Address sharing:** `workers.dev` addresses are public. Share it only with testers. Protecting it with Cloudflare Access is possible (unverified on `workers.dev`).

### 9.2 Production (Amazing Labs' accounts)

Created at the handover, never copied from the alpha:
- Amazing Labs' Cloudflare account, a new Worker and an empty D1 database, on Workers Paid (2.3).
- The real domain, with its DNS on Cloudflare (2.2).
- An SMS provider account opened by Amazing Labs (decision 1); Turnstile keys if approved.
- `ENVIRONMENT=production`: no allow-list, no test code, no banner. The privacy notice, consent wording, DPO and NPC registration are in place first (decision 5).
- The public site moves to the domain in the same step. `tb-ph.pages.dev` then serves a redirect build so old links and installed apps find the new address. People with the app installed reinstall it, as the build plan says.

### 9.3 Handover checklist (build plan section 9, with this plan's additions)

**Before**
- [ ] Decision 9 answered: when, and who at Amazing Labs holds admin access to GitHub and Cloudflare.
- [ ] The real domain registered and held by Amazing Labs, with DNS on Cloudflare (2.2).
- [ ] DPO named, privacy impact assessment done, privacy notice and consent wording approved, retention set (decision 5).
- [ ] NPC registration decided: required once sensitive personal information of 1,000 or more people is processed (NPC Circular 2022-04, unverified [S39]); registering sooner is safer (build plan section 6).
- [ ] The About privacy text, PLAN.md and CLAUDE.md changed (13.1).
- [ ] The doctor's review recorded for every [REVIEW] item (section 12).
- [ ] The Amazing Labs GitHub organisation's plan checked: a private repository moved to a free organisation loses protected branches (build plan section 9).

**GitHub**
- [ ] Every secret and deploy key that belongs to a personal account deleted or replaced.
- [ ] The repository transferred. Issues, pull requests, webhooks, secrets and deploy keys go with it, and old links redirect (build plan section 9). The old name isn't reused.

**Cloudflare**
- [ ] Worker, D1 database, secrets and Turnstile keys created fresh in Amazing Labs' account from the repository, by RUNBOOK section 3's steps with production values.
- [ ] Migrations applied to the empty database. Nothing imported from the alpha.
- [ ] A new `AUTH_SECRET`, `PIN_PEPPER` and `CODE_HMAC_KEY`. A new session secret signs everyone out, which is fine (build plan section 9).
- [ ] Workers Logs invocation logs off; observability settings checked in the dashboard.
- [ ] The public auth routes' per-client limit given production's own number, and a namespace id that no other binding in that account uses (`scripts/care-config.mjs`; decision MC11).
- [ ] The domain pointed at the new Worker; `/fil`, the 404s and `_headers` checked with `post-deploy-check` (2.2).
- [ ] `tb-ph.pages.dev` switched to a redirect build.

**Other services**
- [ ] The SMS provider opened under Amazing Labs, with caps and an alert (T19).

**People**
- [ ] Two-factor sign-in for everyone, least access each, and the RUNBOOK's access list filled in (T14).

**After**
- [ ] The whole test suite, the access matrix included, run against production before any real person uses it (build plan section 9).
- [ ] A restore drill and a breach drill done on production's empty database.
- [ ] Then: the alpha database deleted, the alpha Worker deleted, and the alpha token revoked.

## 10. Phases after approval

Each phase is a branch, reviewed by the lead. Deploys to the alpha are owner-run lines.

| Phase | Work | Needs first |
|---|---|---|
| B | Spike: Better Auth on a local Worker and D1, measuring PIN hashing CPU, cookies, lockout hooks and committed SQL migrations. Then accounts: migrations 0001 to 0003; sign-up, log-in, PIN reset, roles, invitations, consent, the audit log. The service worker and header changes (6.4, 6.3). The `TBPH_CARE` switch. | Plan approved; decisions 1 to 6 |
| C | The patient's record: migrations 0004 and 0005; API; the My care island; the sheet. | Phase B |
| D | Sharing (migration 0006), the health worker's view, the rule. | Phase C; the doctor's answers (section 12) before anything clinical ships |
| E | Privacy pack: notice and consent slots, export, deletion, retention jobs, DPO contact. Built 23 to 24 Nov 2026 by the lead (`_handoff/MY-CARE-PHASE-E-PLAN.md`); the DPO's parts stay open (13.37, 13.38). | Decision 5 |
| F | The full test plan (section 8), device checks, drills. | All of the above |

If the phase B spike shows Better Auth can't meet the CPU limit, the lockout, or `SameSite=Strict` cookies on the free plan, the builder stops and brings the options to the lead: Workers Paid, a custom hasher in the library (which it supports [S26, S28]), or another library.

## 11. What it needs from the owner

### 11.1 The build plan's open decisions

Decisions 1 to 6 block phase B. Decision 9 blocks the handover. Decision 7 (the tab bar) is settled (V27), and decision 8 goes to the doctor (section 12).

| # | Decision | Recommended default | What it blocks |
|---|---|---|---|
| 1 | **Log-in method** | Mobile number with an SMS code at sign-up and PIN reset, a 6-digit PIN daily, with the lockout and pepper in T2. The alpha uses no SMS at all (test code, T18). Production needs an SMS provider with a cost per message, chosen by you (no prices checked here). Session lengths as in T3. | Phase B entirely; production's running cost |
| 2 | **Health worker verification** | You, as admin, issue each invitation for one phone number and facility. Before verifying, you call the facility on its listed number to confirm the person works there. You record how, never an ID number. At Amazing Labs, a named person does this. | Invitations (phase B); sharing (phase D) |
| 3 | **Stage names** | The preview's five, provisionally, until the doctor confirms: Checking symptoms, Getting tested, Treatment: first 2 months, Treatment: months 3 to 6, Treatment completed. | The stage `CHECK` list in migration 0004 |
| 4 | **Who enters medicines** (and, new, who changes the stage) | Both, as the preview does, each labelled with who entered it. A patient can end only their own entries; a health worker can end any. Whether a patient may change their own stage is part of the same answer (13.16). MC26 narrows it: a patient can't set "Treatment completed". MC37 adds the labels to medicines and visits, and a patient can't move off "Treatment completed". | Medicine and stage routes (phase C) |
| 5 | **Privacy ownership** | Name a DPO before any real record exists. The privacy notice, consent text and retention periods are written with them. Section 3.4 has placeholders. | The consent screen's wording and version (phase B); production |
| 6 | **Under-18s** | Adults only in version 1: an "I am 18 or older" tick, no birth date, a guardian flow later after advice. | The sign-up form (phase B) |
| 9 | **Handover** | Before the first real patient, as the build plan recommends. You name who at Amazing Labs holds admin access to GitHub and Cloudflare. | Production; any real data |

### 11.2 New questions from this plan

| # | Question | Recommended |
|---|---|---|
| N1 | Approve Workers with static assets: the alpha as a separate Worker now, production and the public site at the handover (2.2)? | Yes |
| N2 | Run the alpha with no SMS (made-up numbers and a test code), adding SMS only for production? | Yes |
| N3 | Use Turnstile on sign-up and code requests in production? It adds a Cloudflare script and frame to the CSP and a line to the privacy text. | Yes in production; not in the alpha |
| N4 | Does a patient share with a **person** or a **facility team**? The preview's code is a clinic's (`LCP-0817`), while the build plan shares with a worker. | A person in version 1 |
| N5 | The reminder switch stores a choice that nothing sends (13.18). Hide it until reminders are built, or keep it? | Hide it |
| N6 | "A patient or family member" on sign-up (13.13): keep version 1 to the patient's own account? | Yes: "A patient" |
| N7 | One drag behaviour for every sheet: the repo's (no rubber band when pulled up, V23), not the design's soft resistance (13.6)? | Yes |
| N8 | Workers Paid ($5 a month minimum [S4]) for production? | Yes |
| N9 | Add an optional "When did you reach them?" time to Log a check-in (13.17)? It also goes to the doctor. | Your call with the doctor |
| N10 | The addresses `/care`, `/care/account`, `/care/patients` (2.4)? | Yes |
| N11 | V29 says the alpha runs on your "personal" Cloudflare account. I read that as Q7's account used only for TB Health, which you control. Is that right, or did you mean another account? | Q7's TB Health account |
| N12 | A missed dose's time is worked out from its date (the end of that day), not stored as a row (13.27). Accept that? | Yes |

## 12. For the consulting doctor (through the owner)

No clinical recommendations here. Until the doctor answers, the build keeps the prototype's behaviour, marked [REVIEW], and nothing clinical ships.

**Decision 8**
- C1. The complaint list (ten choices, "I feel fine" plus nine), and which two are flagged (now: yellow eyes or skin, blurred vision).
- C2. The two guidance lines: "Tell your health worker about this." and "Tell your health worker today."
- C3. The reasons offered for a missed dose: I forgot, I felt unwell, I ran out of medicine, I was away from home, Something else.

**Items marked [REVIEW] in HANDOFF and the build plan**
- C4. The check-in rule as a whole: two missed days in the last seven, or a flagged complaint in the last three days, cleared by a check-in logged after it (section 4). This includes HANDOFF's question "whether one flagged complaint should always raise it".
- C5. The household note, which reuses Check's sentence about screening people at home word for word. That sentence is itself awaiting clinical review, and Check isn't live (Q9).
- C6. The stage names (decision 3, "confirmed with Dra.").
- C7. Every line of My care's copy (build plan section 7), including the emergency line: "This record does not replace your doctor's advice. If you feel very unwell, call 911 or go to the nearest emergency room."

**New questions raised by this plan**
- C8. "The last seven days": the seven days ending today (the prototype; today can't count, so six finished days), or the seven finished days before today? Example F shows the difference.
- C9. Should the list show "missed two days in a row" separately? It doesn't change the rule (4.3).
- C10. Should a flagged complaint with no check-in stop counting after three days (example D), or stay until a health worker checks in?
- C11. If a patient reports the same flagged complaint again after a check-in (removes and re-adds it), should that raise it again? Editing only the note doesn't.
- C12. Should the rule apply to patients still at "Checking symptoms" or "Getting tested"? Today a flagged complaint there raises nothing.
- C13. With two or more doses a day, is one missed dose a missed day (as now)?
- C14. Should "I ran out of medicine" raise a check-in on its own?
- C15. May a patient mark yesterday's dose as taken? The design allows today only.
- C16. Treatment progress counts 30-day months against a planned length (6 months by default). What lengths should be offered? Learn's figures show 4 months for children with non-severe TB (L6) and 6 months for drug-resistant TB (L7).
- C17. The result types offered (Sputum test (Xpert), Sputum smear, Chest X-ray, Other test).
- C18. Should Log a check-in record when the contact happened, not only when it was saved (N9)?
- C19. A patient may change their own stage (decision 4), and "Treatment completed" stops the rule. Should a patient's own move to "Treatment completed" stop it, or only a health worker's (the lead, 23 Nov 2026)? *Answered by MC26:* only a health worker records it; `POST /care/stage` refuses a patient's `done`. MC37: and refuses a patient's change while it's in force (409 `treatment_completed`).

## 13. Contradictions, risks and unclear points

1. **The privacy promise.** About's row (Q9) says "There are no accounts, and we don't collect personal information." PLAN.md and CLAUDE.md say the site is static and frontend-only. All three must change before My care ships. The privacy text is the owner's to write (Q5).
2. **`post-deploy-check` expects no `Set-Cookie` anywhere.** It must keep that for public pages and learn the API's cookie (2.6).
3. **The service worker would cache the API and signed-in pages as it is** (6.4).
4. **`Permissions-Policy: camera=()` blocks QR scanning** (6.3).
5. **`_headers` doesn't apply to the Worker's responses** [S10]. The API sets its own (5.1).
6. **Sheets: the design's drag differs from V23.** `tbph-sheet.js` adds soft resistance when a sheet is pulled up, and uses a 40% and 0.45 px/ms close rule. V23 kept "no spring or rubber band" on the Filters sheet, with the repo's projection rule (N7).
7. **The repo's sheet body can clip a long list** the way the independent check found (6.2).
8. **`tbph-care.js` rewrites history.**
   - Due doses for any past day come from today's medicines and today's stage. Adding a medicine marks past days missed; removing one (`removeMed`) erases them; setting "Treatment completed" erases every miss.
   - `setFeel` replaces the day's entry.
   - The check-in rule compares dates.

   The build fixes all of these with history (3.2, 4.3).
9. **"Or two in a row" adds nothing** to the rule (4.3).
10. **Flagged complaints expire after three days without a check-in** (C10).
11. **The rule skips patients in screening and testing** (C12).
12. **Sharing codes.**
    - The preview's patient code is permanent ("Made once"), 8 digits: anyone who sees it once could add themselves later.
    - The plan makes it one use and 10 minutes (T6).
    - Sharing works both ways (the patient enters the worker's code, or the worker scans the patient's). The preview's worker code is a clinic's, which raises the person-or-team question (N4).
13. **"A patient or family member".** A family member keeping someone else's record is processing that person's sensitive information without that person's own consent (N6).
14. **The log-in screen asks "I am" Patient or Health worker.** The role belongs to the account; the switch can only confuse. Proposed: drop it.
15. **No "Forgot your PIN?" in the design.** The plan has a reset by SMS code (`POST /auth/reset-pin`); the screen needs designing.
16. **Both the patient and the health worker can change the stage** in the preview, and the stage decides whether the rule applies (decision 4). *As built after MC26:* a patient chooses from four stages; "Treatment completed" is the health worker's alone. *As built after MC37:* a patient can't move off it either. At "done", My care shows "Your health worker records when your treatment is completed." in place of "Update my stage", and the stage sheet shows the line under the four stages. A change sent from a page loaded before "done" is refused (409), and the page reloads to show it.
17. **Log a check-in has no time** (N9, C18).
18. **The reminder switch does nothing yet.** The design keeps only the choice and time. Sending needs Web Push and, on iPhones, the installed app (HANDOFF open question 4; not checked here, unverified). A switch that silently doesn't remind is a risk for a medicine reminder (N5).
19. **The "Test version: any 6 digits work." line** becomes "use the test code you were given" in the alpha (T18). Its Filipino needs FIL-REVIEW.
20. **Workers custom domains need Cloudflare DNS** [S3] (2.2).
21. **`/fil` next to `fil/` isn't covered by Workers' docs** [S8].
22. **The build plan's source for "Cloudflare now recommends Workers"** is the static-assets page, which doesn't say it. The Pages overview does [S1].
23. **Account ids in the repository.** HANDOVER: none. The build plan: everything in the repository. Resolved with templates (2.4).
24. **Better Auth is email-first.** It requires an email (placeholder, 3.2), defaults to `SameSite=Lax` [S26], limits by IP only and in memory [S27], and defaults to an 8-character minimum [S28]. Phase B checks each, and the spike can stop the choice (10).
25. **CPU on the free plan.** The 10 ms CPU limit [S6] against scrypt is unverified (2.3).
26. **The legal figures** (72 hours, 5 days, 100 people, 1,000 people, 250 employees) come from secondary sources, because the NPC's site refused automated fetch [S37, S38, S39]. Counsel or the DPO confirms them (build plan section 6: "not legal advice").
27. **A missed dose's time is derived, not stored.** The owner's brief asks for "a time stored on every complaint, missed dose and check-in". Complaints and check-ins have stored instants. A missed dose is the absence of a mark, so its time is the end of that Manila day, worked out from the date. With back-dating refused (3.2), that time can't change. The alternative is a daily job that writes a `missed_days` row with its time as each day closes: more writes, and a cron run inside the free plan's CPU limit. The owner accepts the derived time or asks for the stored row (N12).
28. **Other laws to ask counsel about** (unverified, not checked): whether laws on notifiable diseases or TB programmes add duties for a TB record app.
29. **The suspend note** (open, the lead's call b). 5.3's suspend route takes a `note`, but 0002 has no column for it, so the route takes none for now.
30. **The daily cap on sign-up and reset codes** (open, the lead's call c; log-in codes left it with review TB-R5). 200 a day is a placeholder in `worker/codes.ts` (`SENDS.daily`). The figure is the owner's, with decision 1's SMS provider.
31. **Rotating `PIN_PEPPER`** (open, found while building phase B). RUNBOOK 5 plans a pepper version in each hash and a `PIN_PEPPER_NEXT` that each log-in re-hashes with. Phase B's hashes carry their scrypt cost only (`worker/pin.ts`'s `s1` format), so today a new pepper means every PIN is reset by code. When rotation comes, a hash with no pepper version reads as version 1 (the lead, 23 Nov 2026).
32. **A removed medicine's last day** (open, for phase D's rule review with the doctor; the lead, 23 Nov 2026). "Remove" ends a medicine today (5.3; design `MyCare.dc.html`), never back-dated. Under 4.3, a dose still unmarked that day becomes a missed dose at midnight. For the doctor, the sharpest case: a medicine removed the same day it was added, by mistake (13.41).
33. **Check and My care together go over the precache budget** (open, for the first release that ships both; the lead, 23 Nov 2026). The service worker precaches at most 61 files (`scripts/build-sw.mjs`). A care build with Check came to 62 at C10 (3e2594f), and MC2's two care offline pages have added two more since; it hasn't been rebuilt. The alpha builds without Check (RUNBOOK 4), at 60 since phase D's D11, when Vite's `preload-helper` chunk came to be shared by public pages and the care islands' dynamic imports. That release needs the budget or the chunking looked at.
34. **Health workers' codes are stored in plain text** (open, found in phase D; DB10). T6's test, "codes in D1 are not the codes shown", holds for patients' one-time codes, which are HMACs. A worker's own code stays in plain text (0002), as phase B built it and the lead accepted, because the design's "Show my code" shows it at any time; a hash would mean showing it once.
35. **Health workers' medicine routes against version 1's scope** (open, found in phase D; DB21). Section 1 leaves "Suggested next" items out of version 1, and the design's handoff lists a health worker setting a patient's medicines among them. Against that, 5.3 has the routes and decision 4 says "both". Phase D built the routes, API only, as with ending a share and replacing a worker's code: no page control until the owner decides.
36. **The list's audit row** (open, found in phase D; DB13). Section 7 audits every health worker read. The record view writes `record_viewed` with the patient. A list load writes one `record_viewed` row with no patient and the target `workers:{id}`, since the shares' created and revoked times say whose rows a load showed, and one row a load keeps writes down. The owner may want a row per patient shown.
37. **The retention periods are placeholders** (open, phase E; decision 5). The periods: unused patients' accounts 24 months, the audit log 24 months, sign-in guards 30 days, invitations 30 days (`worker/retention.ts`). `misconfigured()` refuses production while any stands (`retention_placeholders`), and so does the job. The plan named no period for the audit log, so 24 months is the lead's placeholder.
38. **Telling a patient before an unused account goes** (open, phase E, EQ2). 3.4 says the patient is told in the app, but someone who doesn't log in can't be, and there's no SMS. Meanwhile, W65 tells everyone up front on the account page (MC9), and no message follows. A patient with a live share isn't deleted for not using the app, because a health worker is following the record, but only while that health worker isn't suspended: a suspended worker gets 404 on the record and can't end the share, so nobody follows it (review TB-R1; the owner's decision MC16, which also revised W65 to name the exception). A health worker who isn't verified yet still counts, since an admin can verify them again. The DPO confirms the rule with EQ2 (decision 5).
39. **A deleted health worker's shares go with their account** (open, phase E review). Shares cascade from the worker, so a patient's export no longer shows that they shared with them. The audit log keeps `share_added` with ids only.
40. **An admin downloads but can't delete their own account from the page** (the lead's call, phase E). The delete sheet's words are a patient's and a health worker's. The route allows it (5.3, SELF), but an admin's deletion could leave the alpha without one. The handover (decision 9) names who holds admin.
41. **Entries the API can't retract** (accepted for version 1; the lead, 2 Dec 2026). Only visits, results and questions can be retracted (5.3, T15). For the rest:
   - **A medicine added by mistake** can't be taken back. Remove ends it today (13.32), so today's dose is still due. Left unmarked, it becomes a missed day at midnight, which counts toward the check-in rule (4.3). The medicine also stays in the month and in the health worker's record. The doctor reviews this case with 13.32.
   - **Past days' How I feel, weights and dose marks** can't be corrected. Today's are saved again, or undone.

## 14. Sources

Checked 18 November 2026.

- [S1] Cloudflare Pages overview ("Start new projects with Workers"): https://developers.cloudflare.com/pages/
- [S2] Migrate from Pages to Workers: https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/
- [S3] Workers vs Pages compatibility matrix: https://developers.cloudflare.com/workers/static-assets/compatibility-matrix/
- [S4] Workers pricing (free plan, static assets, D1, Workers Logs, the $5 minimum): https://developers.cloudflare.com/workers/platform/pricing/
- [S5] Static assets billing and limitations: https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- [S6] Workers limits (CPU, static asset files, cron triggers): https://developers.cloudflare.com/workers/platform/limits/
- [S7] Static assets binding (`run_worker_first` as a list of routes): https://developers.cloudflare.com/workers/static-assets/binding/
- [S8] HTML handling: https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/
- [S9] Static site routing (nearest `404.html`): https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/
- [S10] Static assets headers (not applied to Worker responses): https://developers.cloudflare.com/workers/static-assets/headers/
- [S11] Pages Functions pricing: https://developers.cloudflare.com/pages/functions/pricing/
- [S12] Pages Functions routing (`_routes.json`): https://developers.cloudflare.com/pages/functions/routing/
- [S13] Pages direct upload (Functions through Wrangler): https://developers.cloudflare.com/pages/get-started/direct-upload/
- [S14] D1 limits: https://developers.cloudflare.com/d1/platform/limits/
- [S15] D1 Time Travel: https://developers.cloudflare.com/d1/reference/time-travel/
- [S16] D1 import and export: https://developers.cloudflare.com/d1/best-practices/import-export-data/
- [S17] D1 foreign keys: https://developers.cloudflare.com/d1/sql-api/foreign-keys/
- [S18] D1 SQL statements: https://developers.cloudflare.com/d1/sql-api/sql-statements/
- [S19] D1 migrations: https://developers.cloudflare.com/d1/reference/migrations/
- [S20] Workers rate limiting binding: https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
- [S21] Workers Logs: https://developers.cloudflare.com/workers/observability/logs/workers-logs/
- [S22] Turnstile plans: https://developers.cloudflare.com/turnstile/plans/
- [S23] Better Auth phone number plugin: https://www.better-auth.com/docs/plugins/phone-number
- [S24] Better Auth on Cloudflare: https://www.better-auth.com/docs/guides/cloudflare
- [S25] Better Auth database (D1): https://www.better-auth.com/docs/concepts/database
- [S26] Better Auth security (scrypt, origin checks, cookies): https://www.better-auth.com/docs/reference/security
- [S27] Better Auth rate limit: https://www.better-auth.com/docs/concepts/rate-limit
- [S28] Better Auth email and password (length defaults, custom hash): https://www.better-auth.com/docs/authentication/email-password
- [S29] better-auth on the npm registry (1.7.25, 14 Nov 2026, MIT): https://registry.npmjs.org/better-auth
- [S30] `qr` by Paul Miller: https://github.com/paulmillr/qr and https://registry.npmjs.org/qr (0.7.2, 28 Sep 2026, MIT OR Apache-2.0, no dependencies)
- [S31] `uqr`: https://github.com/unjs/uqr and https://registry.npmjs.org/uqr (0.1.3, 3 Apr 2026, MIT)
- [S32] `lean-qr`: https://registry.npmjs.org/lean-qr (2.7.4, 7 Sep 2026, MIT)
- [S33] `qrcode`: https://github.com/soldair/node-qrcode and https://registry.npmjs.org/qrcode (1.5.4, 5 Aug 2024, MIT)
- [S34] MDN, BarcodeDetector: https://developer.mozilla.org/en-US/docs/Web/API/BarcodeDetector
- [S35] `barcode-detector` (depends on `zxing-wasm`): https://registry.npmjs.org/barcode-detector; also checked: `qr-scanner` 1.4.2 (Nov 2022) https://registry.npmjs.org/qr-scanner, `jsqr` 1.4.0 (Apr 2021) https://registry.npmjs.org/jsqr
- [S36] RA 10173, Data Privacy Act of 2012, read on LawPhil's copy: https://lawphil.net/statutes/repacts/ra2012/ra_10173_2012.html. The Official Gazette's copy refused automated fetch: https://www.officialgazette.gov.ph/2012/08/15/republic-act-no-10173/
- [S37] IRR of RA 10173 (not read; unverified): https://privacy.gov.ph/wp-content/uploads/2023/06/IRR_RA-10173-as-amended.pdf
- [S38] NPC Circular 16-03, Personal Data Breach Management (refused automated fetch; unverified): https://privacy.gov.ph/memorandum-circulars/npc-circular-16-03-personal-data-breach-management/
- [S39] NPC Circular 2022-04, registration (refused automated fetch; unverified): https://privacy.gov.ph/wp-content/uploads/2023/05/Circular-2022-04.pdf
