# Phase C build plan: the patient's record (My care)

> Written 23 Nov 2026 by a read-only planning pass, from five read-only maps of the sources: the My care page, the account page, the rules and API, the site, and the decisions and copy rules. The maps stayed in JR's session scratchpad. The plan cites the sources directly. Status and the lead's answers: `_handoff/JR-MY-CARE.md`.

This plan is pinned to `fe94aca` on `build/18-my-care`, with a clean tree. It was made read-only: no files were edited or created and no commands were run beyond reads.

**Abbreviations**

| Short | File |
|---|---|
| P | `docs/MY-CARE-PLAN.md` |
| MC | `design/v8/MyCare.dc.html` |
| AC | `design/v8/Account.dc.html` |
| CJ | `design/v8/tbph-care.js` |
| H | `design/v8/HANDOFF.md` |
| R | `design/v8/README.md` |
| BP | `design/v8/design_handoff_tb_ph/reference/my-care-build-plan.md` |
| pack | `design/v8/design_handoff_tb_ph/reference/content-and-data-pack.md` |
| JR | `_handoff/JR-MY-CARE.md` |
| SH | `design/v8/SiteHeader.dc.html` |

Where the maps disagreed or were thin, I re-read the source myself. Checked this way: MC:301-348, AC:136-169, CJ:1-35 and CJ:100-242, H:195-289, P:95-180, P:540-580, P:625-850, P:1066-1110 and P:1170-1300, the migrations, `worker/` (router, access, validate, d1, `db/people.ts`, routes), the tests that pin today's behaviour, `astro.config.mjs`, `nav.ts`, BaseLayout, `build-sw.mjs`, `check-links.mjs` and `launch-check.mjs`.

**Corrections to the maps:**
- The household sheet's select label exists: `fHomeC` "Have they been checked for TB?" / "Nasuri na ba sila sa TB?" (MC:319/338; H:274).
- `chrome.ts` is serialized whole into the in-place JSON (`InPlaceLanguage.astro:20`) and read by launch-check (`launch-check.mjs:245-257`). So the My care nav labels can't go in `chrome.ts` without changing the public gate's output (see B12).

---

## TL;DR

- **Account page:** phase C builds log-in, the signed-in panel and log-out. Sign-up can't finish: the API requires `adult: true` (`worker/routes/auth.ts:93`), and no design file has a control or wording for it. Sign-up waits for that wording.
- **Order:**
  1. The API first: four slices in `worker/`, `migrations/` and `tests/` only, none of which can change `dist/`.
  2. Then the switch and copy, the tab, the sheet, the account page and the My care island.
  3. Then browser tests on a care build with a stubbed API.
- **Send the lead now:** four decisions (section 4.1), the wording list (section 3.4) and the defaults (section 4.2). Then build C1 to C5 while waiting. D1 (the sheet) is needed before C6.
- **Every slice that touches `src/`, `scripts/` or `astro.config.mjs` proves three things:**
  - the public `dist/` is byte-identical, built in the same folder;
  - the gate's output is the same;
  - the root `npm test` and `npm run check` pass with only the root `node_modules`.

---

## 0. What binds every slice

**The go and its limits**
- The go: "under the same limits: all wording from the design files or the pack, and [REVIEW] items left open" (JR:94). The limits are at JR:115-127.
- Made-up data only, with numbers in the `+63900000000n` pattern (`tests/api/helpers.ts:1-3`).
- Local only: no Cloudflare resource, no SMS, no push.
- No edits under `design/`.
- "With `TBPH_CARE` unset, the build must make the same `dist/` as 9e48e7c" (JR:127).

**The root checks and the release gate** (JR:84-87, :262-265)
- On a fresh worktree with only the root `node_modules`, the root `npm test`, `npm run check` and the gate must pass.
- The gate must give the same verdict and output.
- Nothing under `tests/unit/` may load the account library (`tests/unit/care/hygiene.test.ts:31-40`).

**Guarded jobs**
- Builds, full test suites, the API suite and browser tests run one at a time through `GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh` (CLAUDE.md).
- The API suite is `bash tests/api/run.sh`, after `( cd worker && npm ci --ignore-scripts )` (JR, "How to run the API tests").

**The public `dist/` proof** (JR:176-181, :266-268)
- Build `fe94aca` and the slice in the same scratch folder, one after the other, with:
  `env -u TBPH_CARE SITE_URL=https://tb-ph.pages.dev TBPH_PRODUCTION=true TBPH_CHECK=false GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh npm run build:sample`
- Compare the two `dist/` folders file by file. They must be byte-identical: the last good result was 269 files and service worker version `0a54b57ecbde` (JR:267).
- Run the gate on both builds. Its output must match.

**Each slice is one commit** on `build/18-my-care`. Each slice also updates JR's "Progress (JR)" and keeps the plan current.

---

## 1. Scope

### 1.1 What phase C builds (P:1187: "migrations 0004 and 0005; API; the My care island; the sheet")

1. **Migrations 0004 and 0005.**
   - Both are already written as P 3.2's SQL. They apply in `tests/unit/care/db.test.ts:29` (the `MIGRATIONS` list) and in `tests/api/run.sh`.
   - Changes are allowed only until a database outside this Mac applies them (0004:10-11; 0005:8-9). None is planned (see B25 for G9).
2. **The API: 19 PATIENT routes from P:706-723.** Leave out `PUT /care/reminder` (B3).
   - Retraction is three routes. The router has no alternation: `worker/router.ts:73` takes `/{name}` segments only.
   - Supporting files:
     - `worker/time.ts` and `worker/labels.ts`, named by P 2.4 at P:109 and :111;
     - a record module for due, taken and missed (P 4.3, P:562-568);
     - `worker/db/care.ts`, whose queries all take a `PatientScope` (P:771-772; `worker/access.ts:26-39`);
     - the `Fields` rework (data-A13, `_handoff/JR-MY-CARE-REVIEW.md:71-72`);
     - the `PatientScope` type test (http-A10, `_handoff/JR-MY-CARE-REVIEW.md:30-31`).
3. **Labels.**
   - Codes, the flag set and the list version go in `worker/labels.ts`, server-only (P:111, P:547, P:116).
   - The EN/FIL wording goes in typed dictionaries (P:783).
4. **The `TBPH_CARE` page switch** (P:126):
   - an `envField` that defaults to false;
   - an integration modelled on Check's (`astro.config.mjs:11-40`) that injects `/care`, `/fil/care`, `/care/account` and `/fil/care/account` (N10, P:1223);
   - `noindex` on every `/care` page (P:786).
5. **The tab.**
   - `nav.ts` gains `care` in its lists, filtered by `features.care` (P:129).
   - The design's order: header `SH:61-68`, footer `SiteFooter.dc.html:50-59`, tabs `SH:70` and `:119`, icon `SH:114`.
6. **The account page,** limited (1.2).
7. **The My care island**, ported from MC's `renderVals()` (P:783), with the defaults in section 4.2.
8. **The sheet**: a form layout (Cancel, title, Save) and a centred card from 720px (P:788-809), subject to D1.

### 1.2 Does the account page belong in phase C? Yes, in part

**Why it belongs:**
- **No phase owns it.**
  - P:1186 gives phase B "accounts: … sign-up, log-in, PIN reset …". Phase B built that as the `/auth/*` API: the route table is `worker/routes/index.ts:12-37`, with no island.
  - P:783 names three islands (Account, MyCare, Patients). P:1187 names only "the My care island".
  - If phase C leaves the Account island out, no phase builds it.
- **Nothing else gives a browser a session.**
  - The cookie is `HttpOnly`, `Secure`, `SameSite=Strict`, and only `/auth/signup` or `/auth/login` sets it (P:643; `worker/routes/auth.ts:136`, `:189`).
  - Without a log-in page, the My care island can't be used or reviewed in a browser.
- **The design and the plan both point at it.**
  - MyCare's signed-out state links to it (MC:63-64).
  - Log-out "replaces itself with the log-in page" (P:844).
- **The owner wants it built.** V36: "stop deciding what to build or not" (`git show build/17-design-v3:docs/decisions.md`, line 30).

**Why only in part:**
- **Sign-up can't complete in the UI.**
  - The API refuses sign-up without `adult: true` (`worker/routes/auth.ts:93`).
  - AC has no such control. Its wording, "I am 18 or older", is plan text, English only (P:1207, P:208), and the lead allows wording only from the design files or the pack (JR:125).
  - "A patient" (N6, P:1219) has no design string either. The design has "A patient or family member" (AC:145/159).
  - The test-code hint is false in the alpha (AC:148/162; P:1283).
- **Phase C therefore builds** log-in, the signed-in panel and log-out (slice C7).
- **Sign-up (slice C11) is held** for wording W16 to W18 and W23 to W27 (section 3.4).
- **Until then, tests create accounts through the API**: `signupBody` and `freshCode` in `tests/api/helpers.ts:111-121`, `:147-148`.
- **Log-in has design copy for the happy path only.** `invalid_login`, `locked` and `code_needed` have none (W19 to W22). The island ships with `owner` slots for them, which block the alpha.

### 1.3 Left to later phases

**Phase D** (P:1188):
- the sharing card (MC:221-233) and the share routes (P:724-727), which need `0006_sharing.sql` (P:169);
- `shares` in `GET /care`;
- `/care/patients` and the worker's view (so My care's "Open My patients" link is hidden in C: B11);
- answers to questions (P:742);
- the rule (`worker/rule.ts`, P:108; C4);
- the "who entered it" label (decision 4, P:1205): only patients write in phase C;
- check-ins.

**Phase E** (P:1189): export, delete, withdraw consent, retention jobs, the notice and consent slots (P:693, :696-697).

**Not in v1:**
- sending reminders (N5, P:1218; 13.18 at P:1282);
- photos, a treatment supporter, search (P:44);
- H's "Suggested next, not built" items (H:277-281).

**Open, not built in phase C:**
- the care offline page (lead's call h, JR:54; `src/sw-care-first.ts:7-8`);
- PIN reset (13.15, P:1279).

---

## 2. Slices in build order

| # | Slice | Touches | Changes `dist/`? | Proof |
|---|---|---|---|---|
| C1 | Time, labels, input checks | `worker/`, `tests/unit/care` | No | `tsc -p worker`, `npm test` |
| C2 | Record data layer and derived values | `worker/`, `tests/unit/care` | No | `tsc -p worker`, `npm test` |
| C3a | Reads, doses, medicines, stage (R1-R8) | `worker/`, `tests/` | No | also `tests/api/run.sh` |
| C3b | The other writes (R9-R20, without R15) | `worker/`, `tests/` | No | also `tests/api/run.sh` |
| C4 | Switch, four pages, care copy, gate filter | `src/`, `scripts/`, `astro.config.mjs` | Must not | the full public proof, plus a care build |
| C5 | The tab and nav | `src/lib/nav.ts`, components | Must not | the full public proof, plus a care build |
| C6 | Form sheet and care CSS (needs D1) | `src/islands/care`, `src/styles/care.css`, tests | Must not | `npm test`, public proof |
| C7 | Account page: log-in, signed-in panel, log-out | `src/islands/care`, `src/lib/care` | Must not | `npm test`, `npm run check`, budgets, public proof |
| C8 | My care 1: states, hero, medicine sheet, stage, month, next visit | same | Must not | same |
| C9 | My care 2: records, How I feel, missed dose, weight, questions, household | same | Must not | same |
| C10 | Browser tests on a care build with a stubbed API | `tests/e2e/care` | No | Playwright, guarded |
| C11 | Sign-up (held for wording) | `src/islands/care` | Must not | same as C7 |
| C12 | Plan, runbook and handover records | `docs/`, `_handoff/` | No | none |

### C1. Time, labels and input checks (worker only)

**Add `worker/time.ts`**
- `manilaDate(ms)` through `Intl` with `Asia/Manila` (P:557).
- `manilaDayEnd(date)`: 16:00 UTC on `date` (P:567).
- `addDays`, `daysBetween`, `monthDays(ym)` and `isRealDate`, on `YYYY-MM-DD` strings with UTC arithmetic.
- Don't port CJ:26-30, which uses the device's local `Date`. "Today" is always `manilaDate(ctx.now)` (P:558). The clock is `router.ts:106`.

**Add `worker/labels.ts`, with a header comment marking it [REVIEW]**

| Constant | Source |
|---|---|
| `STAGES` | 0004:29; CJ:8 |
| `FEELINGS` | 0005:25-26; CJ:10 |
| `FLAGGED = ['yellow','vision']` | CJ:11; H:244; P:571; C1 |
| `MISSED_REASONS` | 0005:36; CJ:12 |
| `RESULT_KINDS` | 0004:95; MC:344-347 |
| `HOUSEHOLD_CHECKED` | 0005:72 |
| `WINDOW_DAYS = 7` | P:568; C8 |
| `LIST_VERSION` (0005:18, NOT NULL) | default in B26 |

Nothing in `src/` may import this file (P:116).

**Change `worker/validate.ts`**
- `errors` becomes `Object.create(null)`, so `__proto__` is refused as unknown (data-A13).
- Add these checks:
  - multi-line `text()`, which allows `\n` (`line()` refuses it, `validate.ts:11`, `:46`; notes, the feeling note and questions are textareas, MC:430, :434, :436);
  - `date()` with a real-date check;
  - `time()` against `/^([01]\d|2[0-3]):[0-5]\d$/`, the CHECK at 0004:58;
  - `int(min, max)`;
  - `tenths(min, max)`: one decimal at most, refused, never rounded (`validate.ts:1-4`);
  - `bool()`;
  - `codes(list, min, max)`: distinct values, from a list;
  - an optional `placeId` (`validate.ts:63-67` is required-only);
  - a nullable value for `PUT /care/next-visit`.

**Tests (`tests/unit/care/`, run by the root `npm test`)**
- `time.test.ts`:
  - 15:59:59.999Z and 16:00:00.000Z fall on different Manila dates;
  - the offset is pinned at +08:00;
  - month lengths and a leap day.
- `labels.test.ts`: each list equals its migration's `CHECK (… IN (…))`, the pattern of `hygiene.test.ts:51-55`.
- Additions to `rules.test.ts`:
  - `__proto__` is refused;
  - a newline is allowed in `text` and refused in `line`;
  - `54.15` kg is refused and `54.1` is accepted.

**Proof:** `npx tsc -p worker/tsconfig.json`, then `npm test` (guarded).

### C2. Record data layer and derived values (worker only)

**Add a pure record module: `worker/record.ts` (default B27)**
- `stageOn(d)`: the latest `stage_changes` row with `effective_on <= d`, by `effective_on`, then `created_at` (P:562; index 0004:35).
- `dueTimes(d)`: the times of medicines with `starts_on <= d` and `ends_on` null or `>= d`; none when `stageOn(d) === 'done'` (P:562).
- `taken(d)`: live marks for due times (G22, default B28).
- `missed(d)` (P:566).
- `dayState(d, today)`, giving `taken`, `missed`, `today` or `none` (P:707). A future day has `due` 0, as CJ:190 does.
- `newestUnexplainedMissed(today)` (P:706; CJ:223-226).
- `progress()`, ported from CJ:148-152.
- `flagged(items)`.

Phase D's `rule.ts` reuses this module (P:551).

**Add `worker/db/care.ts`**
- Every function takes a `PatientScope`.
- Child ids are scoped (P:772-773). `medicine_times` and `feeling_items` have no `patient_id` (0004:55-60; 0005:23-28), so they are scoped by a join.
- Conditional writes inside a batch use `RETURNING` and check `results.length`. `Db.batch()` has no `meta` (`worker/db/d1.ts:14`).

**Change `worker/db/people.ts` `addPerson`** (`:70-86`)
- For role `patient`, add `INSERT INTO patients (user_id, updated_at)` to the same sign-up batch (G1, default B1).
- Without it, every record write fails 0004's foreign key (0004:28, :40, …) and answers 500.

**Add a `scoped(ctx)` helper** beside `signedIn` (`router.ts:53-56`).

**Tests**
- `tests/unit/care/sqlite.ts`: move the stand-in from `db.test.ts:37-63` so the new files share it.
- `record.test.ts`:
  - medicines added and ended, stage changes, two doses a day (P:1073);
  - the invariant at P:635: adding a medicine today, ending one, or setting `done` never changes a past day's due, taken or state.
- `care-db.test.ts`:
  - each 0004 and 0005 CHECK refuses a bad row (P:1082);
  - `doses_live` refuses a second live mark and allows one after an undo (0004:72);
  - `weights_live` and `missed_reasons_live` hold one live row per day;
  - two How I feel saves, each a supersede and an insert in one batch, leave exactly one live row for the day (G9; B25);
  - patient B's child id under A's scope returns nothing (T4).
- `db.test.ts`: `addPerson` leaves a `patients` row for a patient only.
- The `PatientScope` **type** test:
  - a `// @ts-expect-error` where a plain object is passed as a scope, checked by `tsc -p worker`;
  - it replaces the text search at `hygiene.test.ts:42-44` (http-A10).

**Proof:** as C1.

### C3a. Reads, doses, medicines and stage (R1 to R8)

**Add `worker/routes/care.ts`**

| Route | Plan line | Notes |
|---|---|---|
| R1 `GET /care` | P:706 | Plus the extras in B2 |
| R2 `GET /care/month?m=YYYY-MM` | P:707 | |
| R3 `GET /care/records?kind=&before=` | P:708 | Default B20 |
| R4 `PUT /care/doses/{timeId}` | P:709 | One conditional `INSERT … SELECT … WHERE` with `RETURNING`. No row: 409 `already_taken` if a live mark exists, else 404. A race that trips `doses_live` is caught as 409, never 500 |
| R5 `DELETE /care/doses/{timeId}` | P:710 | Body `{}` (JR:103) |
| R6 `POST /care/medicines` | P:711 | Defaults B5 and B6 |
| R7 `POST /care/medicines/{id}/end` | P:712 | Own entries only |
| R8 `POST /care/stage` | P:713 | Default D4 / B6 |

- Every route's rules are `['PATIENT']`. `admit()` then gives a worker or admin 403 `wrong_role` and a patient without consent 403 `no_consent` (`access.ts:89-92`).
- Each patient write also bumps `patients.updated_at` (B10).

**Change `worker/routes/index.ts`, and update the exact table pinned at `tests/unit/care/router.test.ts:46-68`.**

**Route-level unit tests: `tests/unit/care/care-routes.test.ts`**
- They run on the SQLite stand-in with the clock set:
  - `makeApp(ROUTES, () => fakeAccounts(id))` (`worker/app.ts`; `tests/unit/care/fakes.ts`);
  - `env.DB` is the SQLite database;
  - `vi.setSystemTime(...)`, because the router reads `Date.now()` at `router.ts:106`.
- They cover:
  - success and each validation code;
  - back-dated `starts_on` or `ends_on` refused with 422 (P:635);
  - 409 and 404 on doses;
  - days crossing Manila midnight;
  - the access matrix for patient A, patient B, a worker, an admin and an anonymous caller on every new route (P:1088-1092; T14 at P:982);
  - B's ids under A's session answer 404 (T4).
- These are the only place past history can be set up. The API tests' D1 is read-only by design (`tests/api/helpers.ts:1-2`), and back-dating is refused.

**API tests on the real Worker: `tests/api/care.test.ts`**
- `GET /care`'s `today` equals the Manila date Node computes at +08:00. **This is the proof that Workers' `Intl` handles `Asia/Manila` (P:557, open).** A Node unit test doesn't answer it.
- Mark, then undo with a `{}` DELETE body.
- A second mark answers 409.
- B's `timeId` answers 404.
- The six headers on every response (`worker/http.ts:5-13`).
- A foreign origin and a missing origin are refused.
- The T10 log scan stays clean with record values in the fixtures (P:956).

**Proof:** `tsc -p worker`, `npm test`, then `GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh bash tests/api/run.sh`.

### C3b. The other writes (R9 to R20, without R15)

| Route | Plan line | Notes |
|---|---|---|
| R9 `POST /care/consultations` | P:714 | Also sets the next visit (B7) |
| R10 `POST /care/results` | P:715 | |
| R11-R13 retract consultations, results, questions | P:716 | No UI (B8); no audit row (B9) |
| R14 `PUT /care/next-visit` | P:717 | No UI (B8) |
| R16 `POST /care/feelings` | P:719 | Supersedes the day's entry; returns `flagged` |
| R17 `POST /care/missed-reasons` | P:720 | 422 `not_missed` outside the window or on a day that wasn't missed |
| R18 `POST /care/weights` | P:721 | Today only; one decimal; no rounding |
| R19 `POST /care/questions` | P:722 | |
| R20 `PUT /care/household` | P:723 | 422 `under_5: more_than_total`, never clamped |

**Tests**
- The same two layers as C3a.
- T9 (P:941-946): `<img src=x onerror=…>` and `</script>` in notes, results, questions and medicine names are stored and returned verbatim.
- `fine` with anything else is refused (P:719).
- The household is refused rather than lowered (P:723; H:286).
- The missed-dose window is tested with the clock set.

**Proof:** as C3a.

### C4. The switch, the four pages, care copy and the gate filter (first slice that could change `dist/`)

**`astro.config.mjs`**
- `TBPH_CARE = envField.boolean({ context: 'server', access: 'public', default: false })` joins `env.schema` (`:51-53`).
- `carePages()` is a copy of `checkPages()` (`:24-40`), named `tbph-care-pages`. It injects:
  - `/care` → `./src/care-pages/care.astro`
  - `/fil/care` → `./src/care-pages/fil/care.astro`
  - `/care/account` → `./src/care-pages/care/account.astro`
  - `/fil/care/account` → `./src/care-pages/fil/care/account.astro`
- It refuses a value that comes from a `.env` file (B22).

**`src/care-pages/`**: one-line wrappers, as `src/check-pages/check.astro:1-6` is.

**`src/views/MyCare.astro` and `src/views/Account.astro`**
- BaseLayout with `current="care"`.
- A new optional `noindex` prop, default false, folded into `indexed` (`BaseLayout.astro:49`). Public HTML is unchanged.
- The banner (B15).
- `<main id="main" tabindex="-1">`.
- Each imports `src/styles/care.css` and nothing else does. That stylesheet starts with the banner and the skeleton.

**Dictionaries** (B12): new flat files `src/content/mycare.ts`, `src/content/account.ts` and `src/content/careChrome.ts`.
- New export names. `src/content/care.ts` is already the facility dictionary (`care.ts:7`).
- Every string in sections 3.2 and 3.3, with the helpers and flags given there.
- Page titles and descriptions sit in these files, not in `meta.ts`, which stays unchanged.

**`scripts/launch-check.mjs`**
- `careBuilt` comes from `build.headers`, with the regex already at `:211`.
- A care-dictionary filter applies in `shipped` (`:127-129`), so a public build's output is unchanged.
- It must land **in the same commit** as the first care string.
- Tests go in `tests/unit/launch-check.test.ts`.

**`scripts/check-links.mjs:138`**: check all four care pages, not only `/care` and `/fil/care`.

**`tests/unit/care-pages.test.ts`**, modelled on `tests/unit/check-pages.test.ts:14-62`:
- unset, empty or `false` gives no routes; `true` gives four;
- bad values and a `.env` value are refused;
- "the only way in": only `src/care-pages` imports the care views, only the care views import the care islands, and only the care views import `care.css`.

**Parity:** `tests/unit/parity.test.ts:44` picks up the new dictionaries by itself. Add a "share no keys" case for any dictionaries an island merges (`:168-186`).

**Proof**
1. The public `dist/` is byte-identical to `fe94aca`'s, built in the same folder (section 0).
2. The gate's output is the same on both builds.
3. `npm test` and `npm run check` pass on a fresh worktree with only the root `node_modules`.
4. A care build passes `check-budgets`, `check-links`, `check-dashes` and `build-sw`'s precache budget: `TBPH_CHECK=false TBPH_CARE=true SITE_URL=… TBPH_PRODUCTION= … npm run build:sample`, the `docs/RUNBOOK.md:122-124` pattern.

### C5. The tab and nav

**`src/lib/nav.ts`**
- `Features` gains an optional `care?: boolean`, so every existing `{ check }` literal still compiles.
- `isLive('care')` is `!!features.care` (`:62-65`), and `NotYetLive` empties (`:9`).
- `LISTS.header` and `LISTS.footer` gain `'care'` after `'data'`, as SH:61-68 and `SiteFooter.dc.html:50-59` order them. `shortcuts` doesn't change (`design/v8/manifest.webmanifest:21-24`).
- `navHref('care')` builds the address with `toLang('/care', lang)` from a care-side constant beside `CARE_PATH` (`src/lib/care-paths.ts:4`).
  - Never add care to `ROUTES` (`src/lib/i18n.ts:32-40`).
  - `precachePages` (`src/lib/offline.ts:16-21`) and the sitemap both iterate `ROUTES`.
- `TAB_ICONS.care` is `'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0'` (SH:114).

**BaseLayout:** `features` becomes `{ check: TBPH_CHECK, care: TBPH_CARE }` (`BaseLayout.astro:7`, `:50`).

**`SiteHeader.astro`, `SiteFooter.astro` and `InPlaceLanguage.astro`** merge `pick(careChrome, lang)` only when `features.care`.
- `chrome.ts` stays unchanged. Its comment at `:28-31` stays true for public builds.
- So `i18n.test.ts:101-108` and `:137-148` and `launch-check.test.ts:306-317` don't move.

**CSS:** `chrome.css:259-261` and `:306-308` are already set up for five tabs and the Filipino wrap.

**Tests**
- Rewrite `tests/unit/i18n.test.ts:83-99`. Its `:98` asserts `navOrder('header' | 'footer')` has no `care`.
- New assertions:
  - with `features.care`, the lists show care in the design's order;
  - without it, they don't;
  - the in-place JSON has `nav_care` only in a care build.

**Proof:** as C4, and a care build showing five tabs.

### C6. The form sheet and care CSS (needs D1)

**`src/islands/care/FormSheet.tsx`** (D1's default: care-only)

*The head and the form*
- The head: Cancel, the title, and Save as a submit button in a `<form novalidate>` (P:794-801; MC:247-290).
- A busy state while the API answers.
- One `role="alert"` line. The sheet stays open with what was typed (P:801).

*Layout and physics*
- A centred card from 45em, which is 720px (em queries per `tokens.css:77-80`; layout per theme.css:748-756).
- The repo's physics, through `src/lib/sheet.ts`'s `releaseVelocity`, `project` and `closesOnRelease`, used unchanged: the 90px projection and no upward rubber band (N7, P:1220).

*Dismissal and focus*
- Escape, a scrim tap and `CloseWatcher` close it.
- Focus goes to the heading. The page is made `inert` and `body` overflow is locked.
- A new `key` per open (P:805).

*Lists*
- `.c-pickbox` rows on choose-several lists (P:808).

**`src/styles/care.css`**
- The classes are listed in the site map's 5.2, mapped to the site's tokens.
- Care-only tokens (`--tb-skel`, `--tb-sheet-fill`) are defined on a care root class, never in `tokens.css`, whose name sets are pinned (`tests/unit/tokens.test.ts:224-228`).
- The sheet-body fix (`min-height: 0` and `grid-auto-rows: max-content`, H:284, P:804) goes in the care class only. `ui.css` stays unchanged.

**Tests to adjust under D1's default.** Name the care files explicitly; don't loosen the rules for everyone.

| File | Lines | Rule it pins |
|---|---|---|
| `tests/unit/phone-feel.test.ts` | :89-105 | `dvh` only on `body`, `.page`, `.sheet` |
| `tests/unit/phone-feel.test.ts` | :136-138 | `touch-action: none` only on `.sheet-grab` |
| `tests/unit/phone-feel.test.ts` | :201-221 | exactly 4 `onTouch*` handlers |
| `tests/unit/phone-feel.test.ts` | :286-297 | only transform and opacity transition: port `.c-swap` without the visibility transition at theme.css:836-837 |
| `tests/unit/depth.test.ts` | :20-30 | the card-shadow groups |
| `tests/unit/depth.test.ts` | :97-110 | which elements carry glass |
| `tests/unit/breakpoints.test.ts` | :59 | the file set, if the pinned Next gets per-language rules (C11) |

**Proof:** `npm test`, and the public proof. `care.css` is imported only by the care views.

### C7. Account page: log-in, signed-in panel, log-out

**New files**
- `src/islands/care/Account.tsx`.
- `src/lib/care/api.ts`, a `fetch` wrapper:
  - JSON bodies, `{}` when a write has no input, DELETE included (P:654);
  - default `same-origin` credentials;
  - never sets `Origin` itself;
  - parses `{"error":{"code","fields"}}` (`worker/http.ts:36-39`) and survives a body that isn't JSON.
- `src/lib/care/phone.ts`: `^09\d{9}$` becomes `+639…`. Anything else gets ePhone (`worker/validate.ts:8`; AC:191).

**Loading:** `GET /api/v1/me`.

**The signed-in panel**
- signedH, then signedAs filled with `display_name`.
- goCare for a patient. A worker gets no goDoctor until phase D (B11).
- Log out.
- MC's `safety` line (B18).

**The log-in form**
- h1Login, then phone with the placeholder `0917 123 4567` (AC:119).
- pin with pinLogin under it, then login.
- Client checks: ePhone and ePin (AC:193-196).
- One `role="alert"` line.
- No "I am" switch (B19).
- 401 `invalid_login`, 429 `locked` and 401 `code_needed` show `owner` slots W19 to W21.
- T24's notice is W22.

**Log-out** (P:841-846)
- `POST /auth/logout` with `{}`.
- Drop the data and show log-in.
- A `pageshow` handler re-checks the session.

**Tests** (root `tests/unit/`, which is type-checked by `astro check`; `tests/unit/care/` uses WebWorker libs, per `tsconfig.json` exclude and `worker/tsconfig.json:24`)
- `care-client.test.ts`:
  - the phone conversion;
  - error codes mapped to dictionary keys;
  - the wrapper always sends a JSON object.
- `care-hygiene.test.ts`:
  - no `innerHTML` or `dangerouslySetInnerHTML` in `src/islands/care` or `src/lib/care` (T9, P:943);
  - nothing in `src/` imports `worker/`, which keeps `FLAGGED` out of every bundle (P:116, P:636);
  - no storage key but `tbph-lang` (P:840).

**Proof:** `npm test`, `npm run check`, a care build within budget (60 KB of gzipped JS per page, `scripts/check-budgets.mjs:21`), and the public proof.

### C8. My care island, part 1

**Files:** `src/islands/care/MyCare.tsx` and `src/lib/care/format.ts`.

**`format.ts`**
- Instants such as `taken_at` and `asked_at` are shown in `Asia/Manila` (B16).
- `YYYY-MM-DD` dates are formatted as calendar dates in UTC.
- `fmtDate` is `{day:'numeric', month:'short', year:'numeric'}`. The weekday-long form serves the date line, the next visit and `whyTitle`.
- `fmtTime` writes "AM"/"PM" in both languages, as MC:364-368 does.

**States** (MC:42-75; P:784)
- **Loading:** the skeleton, sized with classes. Prerendered HTML may carry no `style` (`docs/PLAN.md:40`).
- **Failed:** errText and retry.
- **Signed out:** outLede and login only. Create account comes with C11 (B11).
- **Worker:** docLede only (B11).
- **Admin, unverified worker, no consent:** h1, banner, safety and Log out (W4).

**Hero** (MC:83-123)
- Doses with Mark and Undo.
- 409 or 404 refetches `GET /care` (B21).
- An empty hero shows noMeds and addM.
- **The medicine sheet is in this slice** (MC:432; B5): the empty hero opens it.
- No reminder row (N5).

**Stage card and stage sheet** (MC:140-150)
- A radiogroup in the sheet.
- The progress bar's width is set through CSSOM after hydration.
- With no stage: D3.

**Month view** (MC:152-164)
- From `GET /care/month`.
- Limits run from `treatment_start_on`'s month to this month (MC:412-414).

**Next visit** (MC:166-176). seePlace shows only with a `place_id`, linking to `/place/{id}` (`src/lib/i18n.ts:56`).

**Then** `safety` and Log out (MC:235-239). The demo line is dropped (B11).

**Tests:** formatting, `monthSum` arithmetic and the strip's states in root `tests/unit/`.

**Proof:** as C7.

### C9. My care island, part 2

- **Records** (MC:189-201): three tabs, with the consultation and result sheets. Remove follows D2.
- **How I feel** (MC:125-132, sheet MC:482):
  - "I feel fine" clears the others;
  - the server's `flagged` picks feelToday2; otherwise feelTellHw shows when any item isn't `fine`.
- **The missed-dose card and the Why sheet** (MC:133-139).
- **Weight** (MC:178-188):
  - no date field (B4);
  - the change is measured from `weight_first` (B2);
  - bar heights are set through CSSOM.
- **Questions** (MC:203-214). In phase C every question shows qWait.
- **Household** (MC:215-220): eHome and eHome5 (MC:391), and a blank under-5 is 0 (B24).

**Proof:** as C7.

### C10. Browser tests on a care build (the cheap way)

**Setup**
- Put the tests in `tests/e2e/care/*.spec.ts`, in their own Playwright project.
- Playwright serves a `TBPH_CARE=true` `dist/` through `serve-dist` (`playwright.config.ts:45-49`).
- `page.route('**/api/v1/**')` answers with synthetic fixtures. No same-origin Worker harness is needed.
- A 401 on `/me` is an expected console error (`tests/e2e/fixtures.ts:7`, `:24`; as `no-check.spec.ts:43` does).

**What they cover**
- How I feel at 390×640 and 320×568 scrolls to "Blurred vision" and "Something else", and Save is reachable (P:804, P:1097).
- A second sheet opened within 220 ms of closing the first shows (P:805).
- The banner and the emergency line in every signed-in state (P:785).
- axe on the page and on each open sheet.
- No CSP violation (the fixtures fail on one).
- English and Filipino.
- Focus moves into and out of sheets from the keyboard.
- After log-out, Back shows no record (T12).
- Storage holds only `tbph-lang`.
- Cache Storage has no `/api` or `/care` keys (T11).

**Proof:** `GUARD_NO_DOCKER=1 _handoff/lowmem-run.sh npx playwright test tests/e2e/care/<file> --project=chromium`, file by file (P:1066).

### C11. Sign-up (held)

Built when W16 to W18 and W23 to W27 arrive.
- The mode switch.
- Five steps, each moving focus to its heading with `scrollTo({ behavior: 'instant' })` (AC:180-183; `phone-feel.test.ts:338-347`).
- Back, and Next pinned at 1140px in English and 1240px in Filipino (H:236; site map gap on `.c-pin`).
- The consent card.
- `POST /auth/code`, then `/auth/signup` with `adult: true` and `consent.notice_version` equal to `NOTICE_VERSION` (`worker/routes/auth.ts:21`), tied by a unit test.
- An error from the single sign-up call sends the person to the earliest step that owns a failing field, keeping every value.

### C12. Records

- **`docs/MY-CARE-PLAN.md`:**
  - 2.4: the copy files' location (B12);
  - 5.3: `GET /care`'s extras (B2), the reminder route deferred (B3), `starts_on` optional (B5);
  - 3.2: the `patients` row made at sign-up (B1);
  - 6.2: the sheet (D1).
- **JR's progress.**
- **A RUNBOOK line for a local care build** for review.

---

## 3. Copy inventory

### 3.1 Markers, and where each string goes

**FIL-REVIEW**
- On every Filipino string from the My care files: H:211 and H:268 ("All Filipino here is FIL-REVIEW"), and R:70 for the tab labels.
- `ui()` adds it on its own (`src/content/types.ts:49-52`), and parity requires it on every `ui` string (`parity.test.ts:114`).
- Strings from the 17 Nov preview that H never lists are FIL-REVIEW by the same convention (`docs/PLAN.md:291`, D10).

**[REVIEW]**
- Named items:

| Item | What | Where |
|---|---|---|
| C1 | the complaints and the two flagged | H:261; P:1232 |
| C2 | feelTellHw and feelToday2 | H:262; P:1233 |
| C3 | the missed-dose reasons | H:264; P:1234 |
| C5 | the household note | H:265; P:1238 |
| C6 | the stage names | P:1239; 0004:2-5 |
| C16 | the plan lengths behind "Day {d} of {t}" | P:1251 |
| C17 | the result kinds | P:1252 |

- Plus C7, the blanket: "Every line of My care's copy … including the emergency line" (P:1240), and "Dra. reviews … every line of copy" (BP:123).
- Default B13: put `REVIEW` on every care EN string, Account included, with a note naming the C-item where one applies.

**[VERIFY]:** none in MC, AC, CJ or H for My care.

**Helpers**
- `ui(en, fil, 'MyCare.dc.html' | 'Account.dc.html' | 'tbph-care.js' | 'SiteHeader.dc.html' | 'HANDOFF.md', ['REVIEW'])`.
- The household note is `pack(en, fil, 393, 395, ['REVIEW'])`. The parity test matches a pack string anywhere in its line (`parity.test.ts:85-96`), and pack Filipino needs no FIL-REVIEW (D10).
- Templates with `{n}`, `{d}` and so on are checked piece by piece (`parity.test.ts:91-93`).
- A string with no source is `origin: 'owner'` with empty text (`types.ts:17-18`, `:34`; parity accepts it at `:74-76`).

**No em dash anywhere.** Checked: none in MC:301-348, AC:142-169 or CJ:14-23. `check-dashes` and `parity.test.ts:62-65` enforce it.

**Legend for the tables:** F = FIL-REVIEW. R = [REVIEW] (C7 unless another item is named). In MC, an EN line *n* has its FIL twin at *n*+19.

### 3.2 Strings phase C shows

**Page `<title>` and description**

| Key | EN (source) | FIL (source) | Markers | Slice |
|---|---|---|---|---|
| careTitle | My care \| TB PH (MC:25) | Aking gamutan \| TB PH: `derived`, from the FIL h1 (MC:320), as `meta.ts:52-58` does | F | C4 |
| careDescription | Record your TB consultations, medicines and results, and share them with your health worker. (MC:26) | `owner` (none exists; the `meta.ts:8-15` pattern) | R; blocks the alpha | C4 |
| accountTitle | Create your account \| TB PH (AC:25) | **none**: W28 | R | C4 |
| accountDescription | Create a TB PH account to keep your TB care in one place. (AC:26) | `owner`: W28 | R | C4 |

**Tab and nav: `careChrome`**

| Key | EN | FIL | Source | Markers |
|---|---|---|---|---|
| nav_care | My care | Aking gamutan | SH:66; `SiteFooter.dc.html:55` | F |
| tab_care | My care | Aking gamutan | SH:70; H:233 | F (H:233, R:70) |

**MC, every state** (EN MC:301-304, FIL MC:320-323)

| Key | EN | FIL | Markers | Use in C |
|---|---|---|---|---|
| banner | Test version: don't enter real health information. | Test version: huwag maglagay ng totoong impormasyon sa kalusugan. | F (H:212); R | both pages, alpha only (B15) |
| h1 | My care | Aking gamutan | F; R | |
| outLede | Record your consultations, medicines and results, and let your health worker see how you are doing. | Itala ang iyong mga konsultasyon, gamot at resulta, at ipakita sa iyong health worker ang lagay mo. | F; R | signed out |
| login | Log in | Mag-log in | F; R | signed out |
| docLede | You are signed in as a health worker. | Naka-sign in ka bilang health worker. | F; R | worker |
| hello | Hello, {name} | Kumusta, {name} | F; R | |
| loading | Loading your record | Kinukuha ang iyong record | F (H:216); R | |
| errText | Your record didn't load. Check your connection and try again. | Hindi nakuha ang iyong record. Tingnan ang inyong koneksiyon at subukang muli. | F (H:216); R | |
| retry | Try again | Subukang muli | F; R | |

**Today's medicines** (MC:305/324)

| Key | EN | FIL | Markers |
|---|---|---|---|
| todayH | Today's medicines | Mga gamot ngayong araw | F; R |
| take | Mark as taken | Markahang nainom | F; R |
| takenAt | Taken at {t} | Nainom nang {t} | F; R |
| undo | Undo | Ibalik | F; R |
| noMeds | Add the medicines your doctor prescribed. | Idagdag ang mga gamot na inireseta ng iyong doktor. | F (H:216); R |

**Stage** (MC:307/326; STAGE MC:341/342)

| Key | EN | FIL | Markers |
|---|---|---|---|
| stageH | My stage | Aking yugto | F; R |
| stepOf | Step {n} of 5 | Hakbang {n} sa 5 | F (H:215); R |
| dayOf | Day {d} of {t} | Araw {d} sa {t} | F; R (C16) |
| changeStage | Update my stage | I-update ang aking yugto | F; R |
| stage.screening | Checking symptoms | Sinusuri ang sintomas | F; R (C6, provisional, decision 3) |
| stage.testing | Getting tested | Nagpapasuri | F; R (C6) |
| stage.intensive | Treatment: first 2 months | Gamutan: unang 2 buwan | F; R (C6) |
| stage.continuation | Treatment: months 3 to 6 | Gamutan: buwan 3 hanggang 6 | F; R (C6) |
| stage.done | Treatment completed | Tapos na ang gamutan | F; R (C6) |

The same stage names appear at `Doctor.dc.html:244-245`. "Checking symptoms" does not match `CHECK_NAMES` (`nav.ts:24`).

**Month view** (MC:308-309/327-328; DOW MC:348)

| Key | EN | FIL | Markers |
|---|---|---|---|
| prevM | Previous month | Nakaraang buwan | F (H:216); R |
| nextM | Next month | Susunod na buwan | F (H:216); R |
| monthSum | {n} of {m} days complete, {x} missed. | {n} sa {m} araw ang kumpleto, {x} ang may hindi nainom. | F (H:216); R |
| monthNone | No doses were due this month. | Walang dapat inumin ngayong buwan. | F (H:216); R |
| kTaken | All taken | Nainom lahat | F (H:216); R |
| kMissed | Missed a dose | May hindi nainom | F (H:216); R |
| kToday | Today | Ngayong araw | F (H:216); R |
| dow | Su, Mo, Tu, We, Th, Fr, Sa | Li, Lu, Ma, Mi, Hu, Bi, Sa | F (H:216); R |

**Next visit** (MC:310/329)

| Key | EN | FIL | Markers | Note |
|---|---|---|---|---|
| nextH | Next visit | Susunod na pagbisita | F; R | |
| noNext | No visit scheduled yet. | Wala pang nakatakdang pagbisita. | F; R | |
| seePlace | See this place | Tingnan ang lugar | F; R | only with a `place_id`, which only the API can set in C |

**Records** (MC:311-314/330-333; KIND MC:345/346)

| Key | EN | FIL | Markers |
|---|---|---|---|
| recH | My records | Aking mga record | F; R |
| tabC | Visits | Konsulta | F; R |
| tabR | Results | Resulta | F; R |
| tabM | Medicines | Gamot | F; R |
| empty | Nothing recorded yet. | Wala pang naitatala. | F; R |
| addC | Add a consultation | Magdagdag ng konsultasyon | F; R |
| addR | Add a result | Magdagdag ng resulta | F; R |
| addM | Add a medicine | Magdagdag ng gamot | F; R |
| consult | Consultation | Konsultasyon | F; R |
| nextLabel | Next visit: {d}. | Susunod na pagbisita: {d}. | F; R |
| fDate | Date | Petsa | F; R |
| fPlace | Where | Saan | F; R |
| fWho | Who you saw | Sino ang nakausap mo | F; R |
| fNotes | What was said | Ano ang sinabi | F; R |
| fNext | Next visit (if any) | Susunod na pagbisita (kung mayroon) | F; R |
| fKind | Test | Pagsusuri | F; R |
| fResult | Result | Resulta | F; R |
| fMed | Medicine | Gamot | F; R |
| fAmount | How much, as prescribed | Gaano karami, ayon sa reseta | F; R |
| fTime | Time | Oras | F; R |
| fNote | Note | Paalala | F; R |
| save | Save | I-save | F; R |
| cancel | Cancel | Kanselahin | F; R |
| remove | Remove | Alisin | F; R; **D2** |
| eConsult | Add the date and what was said. | Ilagay ang petsa at ang sinabi. | F; R |
| eResult | Add the date and the result. | Ilagay ang petsa at ang resulta. | F; R |
| eMed | Add the medicine name and the time. | Ilagay ang pangalan ng gamot at ang oras. | F; R |
| kind.xpert | Sputum test (Xpert) | Pagsusuri ng plema (Xpert) | F; R (C17) |
| kind.smear | Sputum smear | Sputum smear | F; R (C17) |
| kind.xray | Chest X-ray | Chest X-ray | F; R (C17) |
| kind.other | Other test | Ibang pagsusuri | F; R (C17) |

**Emergency line and log-out** (MC:318-319/337-338)

| Key | EN | FIL | Markers | Use |
|---|---|---|---|---|
| safety | This record does not replace your doctor's advice. If you feel very unwell, call 911 or go to the nearest emergency room. | Hindi nito pinapalitan ang payo ng iyong doktor. Kung malubha ang nararamdaman mo, tumawag sa 911 o pumunta sa pinakamalapit na emergency room. | F; **R (C7, named)** | My care, and the Account signed-in panel (B18) |
| logout | Log out | Mag-log out | F; R | |

**How I feel** (MC:319/338; complaints CJ:15/19, also H:270)

| Key | EN | FIL | Markers |
|---|---|---|---|
| feelH | How I feel | Ang pakiramdam ko | F (H:269); R |
| feelAsk | How do you feel today? | Kumusta ang pakiramdam mo ngayong araw? | F (H:269); R |
| feelAdd | Add how I feel | Ilagay ang pakiramdam ko | F (H:269); R |
| feelEdit | Change | Palitan | F (H:269); R |
| feelToday | Today | Ngayong araw | F; R |
| feelLast | Last time, {d}: {x} | Huling beses, {d}: {x} | F (H:269); R |
| feelTellHw | Tell your health worker about this. | Sabihin ito sa iyong health worker. | F; **R (C2)** |
| feelToday2 | Tell your health worker today. | Sabihin ito sa iyong health worker ngayong araw. | F; **R (C2)** |
| fFeelNote | Anything to add? (optional) | May idaragdag ka pa? (opsiyonal) | F (H:269); R |
| eFeel | Choose at least one. | Pumili ng kahit isa. | F (H:269); R |
| feel.fine | I feel fine | Maayos ang pakiramdam ko | F; R (C1) |
| feel.nausea | Nausea or vomiting | Pagduduwal o pagsusuka | F; R (C1) |
| feel.appetite | No appetite | Walang ganang kumain | F; R (C1) |
| feel.joint | Joint pain | Pananakit ng kasukasuan | F; R (C1) |
| feel.rash | Skin rash or itching | Pantal o pangangati ng balat | F; R (C1) |
| feel.tingling | Numbness or tingling in hands or feet | Pamamanhid o pangingilig ng kamay o paa | F; R (C1) |
| feel.dizzy | Dizziness | Pagkahilo | F; R (C1) |
| feel.yellow | Yellow eyes or skin | Paninilaw ng mata o balat | F; R (C1, flagged: server only) |
| feel.vision | Blurred vision | Panlalabo ng paningin | F; R (C1, flagged: server only) |
| feel.other | Something else | Iba pa | F; R (C1) |

**Missed dose** (MC:319/338; reasons CJ:16/20, also H:271, with "Something else" at H:270)

| Key | EN | FIL | Markers |
|---|---|---|---|
| whyTitle | You missed a dose on {d} | May hindi ka nainom noong {d} | F; R |
| whyNote | Knowing why helps your health worker help you. | Makakatulong sa iyong health worker kung alam nila ang dahilan. | F; R |
| whyBtn | Say what happened | Sabihin ang nangyari | F; R |
| whySheet | What happened? | Ano ang nangyari? | F; R |
| eWhy | Choose one. | Pumili ng isa. | F; R |
| why.forgot | I forgot | Nakalimutan ko | F; R (C3) |
| why.unwell | I felt unwell | Masama ang pakiramdam ko | F; R (C3) |
| why.ranout | I ran out of medicine | Naubusan ako ng gamot | F; R (C3) |
| why.away | I was away from home | Wala ako sa bahay | F; R (C3) |
| why.other | Something else | Iba pa | F; R (C3) |

**Weight** (MC:319/338; also H:272)

| Key | EN | FIL | Markers |
|---|---|---|---|
| wtH | My weight | Aking timbang | F; R |
| wtAdd | Add my weight | Idagdag ang aking timbang | F; R |
| wtNone | No weight recorded yet. | Wala pang naitalang timbang. | F; R |
| wtUp | Up {n} kg since {d} | Tumaas nang {n} kg mula {d} | F; R |
| wtDown | Down {n} kg since {d} | Bumaba nang {n} kg mula {d} | F; R |
| wtSame | Same as on {d} | Katulad noong {d} | F; R |
| wtWhen | Weighed on {d} | Tinimbang noong {d} | F; R |
| fKg | Weight in kilograms | Timbang sa kilo | F; R |
| eKg | Enter a weight between 2 and 300 kg. | Maglagay ng timbang mula 2 hanggang 300 kg. | F; R |

The weight figure itself is formatted as `toFixed(1) + ' kg'` (MC:474). That is a format, not copy.

**Questions** (MC:319/338; also H:273)

| Key | EN | FIL | Markers | Note |
|---|---|---|---|---|
| qH | Questions for my health worker | Mga tanong para sa aking health worker | F; R | |
| qNote | Write them down so you remember at your next visit. | Isulat para hindi makalimutan sa susunod na pagbisita. | F; R | |
| qAdd | Add a question | Magdagdag ng tanong | F; R | |
| fQ | Your question | Ang iyong tanong | F; R | |
| eQ | Write your question first. | Isulat muna ang iyong tanong. | F; R | |
| qAsked | Asked {d}. | Itinanong noong {d}. | F; R | |
| qWait | Not answered yet. | Hindi pa nasasagot. | F; R | |
| qAns | Answered by {who} on {d}. | Sinagot ni {who} noong {d}. | F; R | rendered only if an answer exists: none before phase D |
| hw | a health worker | isang health worker | F; R | the fallback for `{who}` |

**Household** (MC:319/338; `{c}` words CJ:18/22; also H:274)

| Key | EN | FIL | Markers |
|---|---|---|---|
| homeH | People I live with | Mga kasama ko sa bahay | F; R |
| homeNone | Not added yet. | Hindi pa nailalagay. | F; R |
| homeText | {n} people, {k} under 5 years old. Checked for TB: {c}. | {n} katao, {k} ang wala pang 5 taong gulang. Nasuri na sa TB: {c}. | F; R |
| checked.all (`{c}`) | all of them | lahat | F; R |
| checked.some (`{c}`) | some of them | ilan pa lang | F; R |
| checked.none (`{c}`) | not yet | wala pa | F; R |
| homeAdd | Add the people I live with | Idagdag ang mga kasama ko sa bahay | F; R |
| homeEdit | Update | I-update | F; R |
| homeNote | If someone at home has TB, everyone in the household should be screened, and some may be offered TB preventive treatment (TPT). | Kung may TB ang isang kasama sa bahay, dapat ipa-screen ang lahat ng nasa bahay, at maaaring bigyan ang ilan ng TB preventive treatment (TPT). | **R (C5)**. Use `pack(…, 393, 395)`: pack:393 and :395, under pack:236 "[REVIEW]". No FIL-REVIEW |
| fHomeN | How many people live with you? | Ilan ang kasama mo sa bahay? | F; R |
| fHome5 | How many are under 5 years old? | Ilan ang wala pang 5 taong gulang? | F; R |
| fHomeC | Have they been checked for TB? | Nasuri na ba sila sa TB? | F; R |
| hAll | Yes, all of them | Oo, lahat | F; R |
| hSome | Some of them | Ilan pa lang | F; R |
| hNone | Not yet | Hindi pa | F; R |
| eHome | Enter how many people live with you. | Ilagay kung ilan ang kasama mo sa bahay. | F; R |
| eHome5 | The number under 5 can't be more than the number of people. | Hindi puwedeng mas marami ang wala pang 5 taong gulang kaysa sa bilang ng mga kasama mo. | F (H:286); R |

`checked.*` fills `{c}` in homeText, and `hAll`/`hSome`/`hNone` are the sheet's options for the same codes (CJ:18/22 against MC:319/338).

**Account, phase C part** (AC:142-155 EN, AC:156-169 FIL)

| Key | EN | FIL | Source | Markers |
|---|---|---|---|---|
| banner | as MC above | as MC above | AC:142/156 | F; R |
| h1Login | Log in | Mag-log in | AC:144/158 | F; R |
| phone | Mobile number | Mobile number | AC:147/161 | F; R |
| pin | 6-digit PIN | 6-digit na PIN | AC:149/163 | F; R |
| pinLogin | The PIN you chose when you signed up. | Ang PIN na pinili mo noong nag-sign up ka. | AC:149/163 | F; R |
| login | Log in | Mag-log in | AC:152/166 | F; R |
| ePhone | Enter an 11-digit mobile number, like 09171234567. | Maglagay ng 11-digit na mobile number, gaya ng 09171234567. | AC:153/167 | F; R |
| ePin | Your PIN needs 6 digits. | Kailangang 6 na digit ang PIN. | AC:153/167 | F; R |
| signedH | You are signed in | Naka-sign in ka | AC:155/169 | F; R |
| signedAs | Signed in as {name}. | Naka-sign in bilang {name}. | AC:155/169 | F; R |
| signedPlain | This phone is signed in. | Naka-sign in ang phone na ito. | AC:155/169 | F; R; fallback only |
| goCare | Open My care | Buksan ang Aking gamutan | AC:155/169 | F; R |
| logout | Log out | Mag-log out | AC:155/169 | F; R |
| placeholder | 0917 123 4567 | 0917 123 4567 (the same) | AC:119, markup | none |
| safety | MC:318/337 | MC:318/337 | (B18) | F; R (C7) |

### 3.3 Strings in the design that phase C doesn't show

- **Kept in the dictionary for C11 (sign-up)** (AC:143-154 and AC:157-168):
  - modeAria, segNew, segLogin, back, next;
  - stepOf ("Step {n} of 5" / "Hakbang {n} sa 5");
  - h1[0..4]: "Who are you?", "Your mobile number", "Enter the code", "Choose a 6-digit PIN", "Before you start" / "Sino ka?", "Ang iyong mobile number", "Ilagay ang code", "Pumili ng 6-digit na PIN", "Bago ka magsimula";
  - rPatientNote, rDoctor, rDoctorNote, name, invite;
  - phoneNote ("We'll text you a 6-digit code." / "Magte-text kami ng 6-digit na code."; the alpha sends no SMS, N2);
  - otp, sent ("Sent to {p}." / "Ipinadala sa {p}."; H:215 writes `{number}`), resend, resent;
  - pinNew;
  - consent (AC:151/165): decision 5's draft under `care-draft-1` (`auth.ts:17-21`). PLACEHOLDER flag? See W34;
  - privacy (AC:151/165): links to About, whose text still says there are no accounts (W33);
  - create;
  - eName, eCode, eOtp, eConsent.
- **Never shipped:**
  - rPatient "A patient or family member" / "Pasyente o kapamilya" (AC:145/159): N6 replaces it (W18);
  - otpDemo (AC:148/162): false in the alpha (W17);
  - roleH, rShortP, rShortD (AC:150/164): B19;
  - demo (AC:154/168; MC:319/338): untrue in the real build (B11);
  - worker (AC:155/169): the prototype session's name.
- **Phase D:**
  - My care's sharing strings: shareH, shareNote, since, stop, shareCode, showQr, codeLabel, eCode, qrTitle, qrAria, qrNote (MC:315-317/334-336);
  - close (MC:314/333; QR sheet only);
  - goDoctor (MC:303/322; AC:155/169).
- **Hidden until C11:** create (MC:302/321).
- **N5, not rendered:** remind, remTime (MC:306/325).
- **Removed by the design; never use:** "No medicines for today. Add the ones your doctor prescribed under Medicines." (H:218).

### 3.4 Strings phase C needs that no source provides (the builder writes none)

Each is an `owner` slot: an empty string that blocks the alpha. Plan text doesn't count as a source: the lead allows wording only from the design files or the pack (JR:125), and call h set the precedent for plan text (JR:54; P:838).

**My care**

| # | Needed for | Why no source | What C does meanwhile | Cite |
|---|---|---|---|---|
| W1 | A save that fails in a sheet: network, 5xx, 400, 413, 415, or an unexpected 404 or 409 | Only per-field errors and the load failure's errText exist | Sheet stays open with what was typed; busy cleared; the alert line is the owner slot | P:801; MC:304/323 |
| W2 | Mark or Undo failing on the network | none | Mark unchanged, no text. A 409 or 404 refetches and needs no text | P:709-710 |
| W4 | A patient without consent, an admin, or an unverified or suspended worker, on `/care` and `/care/account` | No designed state | h1, banner, safety, Log out | `access.ts:89-103`; MC:399 checks `doctor` only |
| W5 | Text too long (`too_long`): name 80, amount 60, note 120, place 120, `seen_by` 80, notes 2000, result 500, feeling note 500, question 500 | none | No `maxlength`, which would cut pasted text silently (R:62); the alert is the owner slot | 0004:41-43, :79-81, :96; 0005:17, :56 |
| W6 | Household total over 40, negative or not whole | eHome covers a blank only; eHome5 covers under-5 over the total | Owner slot | 0005:70-71; MC:391 |
| W7 | A weight with more than one decimal | eKg covers the range only; the prototype rounds silently (CJ:218) | Owner slot, or eKg (lead's call) | P:721; R:62 |
| W8 | The FIL description of `/fil/care` | MC:26 is English only | `owner` (`meta.ts:8-15`) | `docs/PLAN.md:133` |
| W9 | Ending a medicine, if D2 rejects "Remove", and showing an ended one | Only "Remove" / "Alisin", which deletes in CJ:184 | Per D2 | P:340, :712; MC:426 |
| W10 | Retract: the action, a confirmation, a retracted entry's look | none | Routes only, no UI | P:163, :716; T15 at P:987 |
| W11 | "Show more" for records | none | First page only (B20) | P:708 |
| W12 | A next-visit editor, including clearing it | Only a consultation's "Next visit (if any)" exists | Route only (B8) | P:717; CJ:181 |
| W13 | Treatment start and planned months | No field or route | The prototype's auto-set (B6) | P:318-319; C16 |
| W14 | "Who entered it" | Only `Doctor.dc.html:219/235` "Note from a health worker" | Phase D (only patients write in C) | P:1205, :708 |
| W15 | The care offline page | Call h | The browser's own error | JR:54; `sw-care-first.ts:7-8` |

**Account**

| # | Needed for | Cite | Blocks |
|---|---|---|---|
| W16 | The "I am 18 or older" tick: label, error and placement. Plan EN only, no FIL | `auth.ts:93`; P:208, :1002, :1207 | **C11** |
| W17 | The alpha's test-code hint. 13.19 paraphrases only, with no FIL | AC:148/162; P:1283 | C11 |
| W18 | The "A patient" role label. Or reuse rShortP "Patient" / "Pasyente" (AC:150/164; H:215)? | P:1219, :1277 | C11 |
| W19 | 401 `invalid_login`: one generic error | `auth.ts:178`, `:185`; T2 | C7's failure path |
| W20 | 429 `locked` with `Retry-After` in seconds; how to show the time | `auth.ts:24-25`; `guard.ts:11-18`; P:1096 | C7 |
| W21 | 401 `code_needed` after the third lockout. May the otp, resend and resent strings be reused? | `auth.ts:156-157`; P:763 | C7 |
| W22 | T24's notice: EN "There were {n} wrong PIN tries since you last logged in." (plan only), no FIL, no n=1 form, no place on the page | P:1044; `auth.ts:189` | C7 |
| W23 | 401 `invalid_code` at sign-up: wrong, expired or used code | `auth.ts:102-105` | C11 |
| W24 | 409 `phone_taken` | `auth.ts:107-113` | C11 |
| W25 | `pin: common` | `pin.ts:12-26`; `auth.ts:61` | C11 |
| W26 | An invitation refused (`invite_code: invalid`) | `auth.ts:103-104` | C11 (worker) |
| W27 | `display_name` too long or invalid | `validate.ts:39-49` | C11 |
| W28 | The account page's FIL title and description, and whether the EN title "Create your account" fits a page that only logs in | AC:25-26 | C4 |
| W29 | A failed log-out (500 can leave the session alive) | `accounts.ts:255-277` | C7, C8 |
| W30 | 503 `paused`, 503 `unavailable`, 500 or a network failure on the account page | `router.ts:122`; `app.ts:19-23` | C7 |
| W33 | About's privacy text, which still says there are no accounts | P:1257; R:71 | C11's privacy link |
| W34 | The final consent wording (decision 5, with the DPO); whether the draft carries `PLACEHOLDER` | P:1206; `auth.ts:17-21`; JR:82 | C11 |

---

## 4. Decisions

### 4.1 Decisions that block a slice: send these to the lead now, then build C1 to C5

**D1. The sheet. Blocks C6 and every sheet in C8 and C9.**
- The conflict:
  - P:790-801 wants one component, `BottomSheet`, with a new form layout.
  - `src/ui/controls.tsx` ships as the public chunk used by Places (`Places.tsx:20`), and `ui.css` is public CSS (`BaseLayout.astro:21`). Any edit changes public bytes, which JR:127 forbids.
  - P:141 ships the body fix as a separate public release, only with the owner's yes.
- **Recommended default:**
  - a care-only `FormSheet` with care-only classes;
  - it reuses `src/lib/sheet.ts`'s physics unchanged, which honours N7 (P:1220) and V23;
  - the CSS tests are widened to name the care files explicitly (the C6 table);
  - it folds into `BottomSheet` at the public release that carries the body fix, with the owner's yes.
- **The cost:**
  - for a while there are two sheet components, against P:790;
  - `phone-feel.test.ts:221` counts 8 touch handlers instead of 4.
- **The alternative:** change `BottomSheet` now and ship the body fix publicly first (P:141). That needs the owner's yes, and the public `dist/` changes.

**D2. "Remove" on a medicine. Blocks only that control in C9.**
- The plan never deletes a medicine: it ends it, with `ends_on` today or later, and the medicine is still due on `ends_on` (P:340, P:562, P:712).
- **Recommended default:**
  - keep "Remove" / "Alisin" (MC:314/333);
  - it calls `POST …/end` with `ends_on` = today (all medicines are the patient's own in C; decision 4, P:1205);
  - no confirmation, as in the design;
  - the entry leaves the Medicines tab at once;
  - today's dose stays in the hero until Manila midnight.
- **The alternative:** hide Remove until W9's wording exists.

**D3. A new patient with no stage row. Blocks the stage card in C8.**
- Nothing sets an initial stage. `STAGES.indexOf(undefined)` would give "Step 0 of 5" (MC:405, :455-456).
- **Recommended default:**
  - store nothing;
  - show stageH, the strip with every step `todo`, and changeStage;
  - hide stepOf, the label and the progress bar.
  - This needs no copy and claims nothing about the person.
- **The alternative:** the design's empty review state, which shows `testing` (MC:404). It asserts "Getting tested".

**D4. Confirm the reading of decision 4:** a patient may change their own stage (`POST /care/stage`, P:713).
- The default text says "Both, as the preview does" (P:1205), and the preview lets both change it (13.16 at P:1280).
- It needs confirming because the stage decides whether the rule applies.
- Default: yes. It blocks the stage sheet in C8 only if the answer is no.

### 4.2 Defaults the builder takes and reports (cited; none needs new copy)

- **B1. The `patients` row.** `addPerson` creates it at sign-up for patients (`worker/db/people.ts:70-86`; G1). `GET /care` answers an empty record if it's missing.
- **B2. `GET /care` returns four things P:706 doesn't list:**
  - `today`: the phone never sends "today" (P:555, :558), and the sheets need it (MC:375);
  - `feeling_last`: for feelLast (MC:441, :471);
  - `weight_first`: "since {d}" counts from the first weight (MC:445, :475; H:249 "the change since the first one");
  - `treatment_start_on`: for the month view's lower bound (MC:413, :461).

  It leaves out `shares` (0006 is phase D) and `reminder` (N5).
- **B3. `PUT /care/reminder` isn't built in C.** N5 is "Hide it" (P:1218; JR:21). The columns stay (0004:20-21).
- **B4. The weight sheet drops its Date field.** The server sets today (P:558, :721; G8).
- **B5. The medicine sheet's one time** goes as `times: [t]`. `starts_on` becomes optional and the server defaults it to today. The design has no date field (MC:432; P:711).
- **B6. The treatment start is ported from the prototype.**
  - `treatment_start_on = coalesce(…, today)` on the first medicine, or on the first move into `intensive` or `continuation` (CJ:183, :185).
  - `planned_months` stays 6 (0004:16; C16 open).
  - This follows "the build keeps the prototype's behaviour" (P:1229).
- **B7. A consultation's next visit.** A consultation with `next_visit_on` sets `patients.next_visit_on` and `next_visit_place`, with no place id (CJ:181; G4).
- **B8. API only, no UI:** the retract routes and `PUT /care/next-visit` are built and tested (W10, W12). `{ "on": null }` clears the next visit, because `readJson` refuses a bare `null` (`http.ts:103`).
- **B9. No audit rows for patient routes.**
  - That follows P:310.
  - Conflict, reported to the lead: RUNBOOK 6 step 3 replays `entry_retracted` after a restore (`docs/RUNBOOK.md:163-169`).
  - `questions` also has no `retracted_by` (0005:62).
- **B10. Every patient write bumps `patients.updated_at`,** as CJ:106's `touch()` does. `Doctor.dc.html:217` reads it.
- **B11. Hidden in phase C:**
  - the sharing card;
  - both demo lines;
  - goDoctor, until phase D. The island renders it client-side, so `check-links` would never see the dead link;
  - "Create account", until C11.
- **B12. Copy in new flat `src/content/` files, with a launch-check care filter in the same commit.**
  - Departs from P:116, which puts copy in `src/lib/care/`.
  - Why: `parity.test.ts:44` and `launch-check.mjs:245-257` read only flat `src/content/*.ts`.
  - A care build's gate run then lists every open care string. The public output stays the same.
  - `careChrome` is kept apart from `chrome.ts`.
- **B13. `REVIEW` on every care EN string** (C7 at P:1240; BP:123).
- **B14. No in-place language switch on the care pages** (`docs/PLAN.md:102`).
  - The record is on the server, so the other language's page refetches it. Typed sign-up values aren't kept.
  - Islands receive one language's strings, which also saves budget.
- **B15. The banner shows only when `TBPH_PRODUCTION` isn't `true`.** The alpha builds without it (P:785; T18 at P:1012; P 2.5, "The alpha builds with … `TBPH_PRODUCTION=`").
- **B16. Instants show in `Asia/Manila`** (P:555). `fmtTime` keeps "AM"/"PM" in both languages, as MC:368 does.
- **B17. The flag list stays on the server.**
  - The client holds the ten codes as label keys only.
  - P:636's `dist/` test greps for `FLAGGED`, the flag array literal and `needsCheckIn`, not for the bare codes (G15).
- **B18. The emergency line goes on the Account signed-in panel too** (P:785; BP:124). The string is MC:318/337.
- **B19. The log-in "I am" switch is dropped.** P:700 says the role is never chosen at log-in, and the API refuses a `role` field (`auth.ts:147`). 13.14 (P:1278) proposed dropping it, but it isn't one of N1 to N12: the lead confirms.
- **B20. Records:** pages of 50 by a random-id cursor; the island loads the first page only (W11). `kind` is plan 708's own parameter.
- **B21. Errors from the API:**
  - any failure to load shows the designed failed state, errText and Try again;
  - 401 shows the signed-out state;
  - 409 or 404 on a dose refetches the record.
- **B22. The switch reads `process.env` only.** The integration throws if a `.env` file sets it. `build-sw.mjs:28`, `build-headers.mjs:13` and `check-links.mjs:29` read only the environment, so a `.env` value would build care pages behind the public service worker.
- **B23. Care-only `_astro` files stay out of the precache.** The care pages are network-only (`src/sw-care-first.ts:13`), and the precache budget is 61 entries (`build-sw.mjs:22`).
- **B24. A blank under-5 count is 0, as the prototype has it** (CJ:235; MC:391). Only a blank total gives eHome.
- **B25. G9 needs no schema change.**
  - The supersede and the insert go in one `db.batch()`, which runs as one transaction.
  - A `care-db.test.ts` case proves it leaves one live row.
- **B26. `LIST_VERSION = 'tbph-2026-11-18d'`,** the design drop's version (R:3). The lead confirms it, as it did `care-draft-1` (JR:82).
- **B27. Due, taken and missed live in `worker/record.ts`.** Phase D's `rule.ts` imports it (P:108 names only `rule.ts` and `time.ts`).
- **B28. `taken(d)` counts live marks for due times only** (G22). A future day's `due` is 0, as CJ:190 has it.
- **Also:**
  - How I feel items come back in the labels list's order. `feeling_items` stores a set (0005:27).
  - My care's `docs/decisions.md` doesn't have V36 on this branch. It's at `build/17-design-v3:docs/decisions.md` lines 29-49, and `CLAUDE.md:6` still says "plan only". The rebase is pending (JR:16).

### 4.3 For the doctor, through the owner: report only, never resolve

- C1, C2, C3, C5, C6, C7, C13, C15, C16 and C17 apply to phase C (P:1232-1252).
- Pack L6 says to tell a health worker "right away" about a bad rash, numbness or vomiting that won't stop (pack:134/140). The flag list flags only `yellow` and `vision` (CJ:11). Those other complaints get the softer "Tell your health worker about this."

---

## 5. Risks

1. **The public build stays byte-identical with `TBPH_CARE` unset.**
   - **Shared files that ship publicly; don't edit them:**
     - `src/lib/i18n.ts`, a client chunk;
     - `src/ui/controls.tsx` and `src/lib/sheet.ts`, the public controls chunk;
     - `src/content/types.ts`;
     - `src/scripts/*`;
     - `tokens.css`, `global.css`, `chrome.css`, `ui.css`;
     - `chrome.ts` (the in-place JSON, `InPlaceLanguage.astro:20`);
     - `src/lib/offline.ts`.
   - **Build-time files; edits are safe only if the HTML they render doesn't change:** `nav.ts`, BaseLayout, SiteHeader, SiteFooter, InPlaceLanguage.
   - **New Astro configuration** (a new `envField`, a new integration, a new BaseLayout prop) is unproven until the same-folder comparison passes. Do that in C4, before anything else lands on top.
   - **Care code can't reach the public graph:** the care pages are injected only when the switch is on.
   - The proof is in section 0. The four `worker/`-only slices can't change `dist/`.
2. **The gate's output must stay the same** (JR:262-265).
   - Any string added to `src/content` changes the counts unless launch-check filters it (`launch-check.mjs:127-129`, :146-178).
   - The filter and the first care string land together (C4).
   - `readBuild`'s shape must not change, or `launch-check.test.ts:201`, `:207` and `:210` move.
3. **The root `npm test` must not load the account library.**
   - `hygiene.test.ts:31-40` scans `tests/unit/**` for imports of `worker/index.ts`, `worker/accounts.ts` or `better-auth`.
   - `worker/routes/*.ts` must never import `accounts.ts` (`hygiene.test.ts:33`). `routes/index.ts` doesn't today.
   - Where tests go:
     - Worker-side tests go in `tests/unit/care/`, type-checked by `worker/tsconfig.json` (WebWorker libs, no DOM);
     - island and client tests go in root `tests/unit/`, which `astro check` covers;
     - root `tsconfig.json` excludes `worker` and `tests/unit/care`.
   - The root `npm test` already needs Node 22's SQLite (JR: "Facts to know").
4. **Budgets.**
   - At most 60 KB of gzipped JS per page, props included (`check-budgets.mjs:4-7`, :21). B14 halves the props by passing one language.
   - The precache allows 61 entries and 3 MB (`build-sw.mjs:22`; `pwa.test.ts:47-51`; `docs/PLAN.md:182`).
     - Care builds precache every `_astro` file (`build-sw.mjs:42-45`).
     - The site map counts 56 entries in a no-Check sample build, so the care islands could exceed the budget.
     - B23 keeps them out. Recount in C4's care build.
5. **The service worker.**
   - A care build bundles `src/sw-care.ts`, which sends `/api`, `/care` and `/fil/care` to the network only (`src/lib/care-paths.ts:4`; `src/sw-care-first.ts:13`).
   - Never add care to `ROUTES` (`i18n.ts:32-40`): that would precache the pages and list them in the sitemap (`offline.ts:16-21`; `site.ts:28-31`).
   - No offline page in C (call h).
   - Nothing stored but `tbph-lang`.
   - The `pageshow` re-check (P:846).
   - `_headers` sends `Cache-Control: no-store` on the care pages already (`src/lib/headers.ts:10-15`).
   - **The `.env` asymmetry:** see B22. `check-links.mjs:138` checks only `/care` and `/fil/care` today, so extend it to all four pages (C4).
6. **The CSP.**
   - Prerendered HTML can't carry `style` attributes (`docs/PLAN.md:40`; `astro.config.mjs:115`).
   - Skeleton sizes (MC:43-48) become classes. The progress width and the weight bars are set through CSSOM after hydration.
   - The browser fixtures fail on any CSP violation or console error (`tests/e2e/fixtures.ts:5-31`).
7. **The site's CSS tests reject theme.css as it is.**
   - `phone-feel.test.ts`: `dvh` at theme.css:735 and :750, `touch-action: none` at :740, the visibility transition at :836-837.
   - `depth.test.ts:20-30` for `.c-card`, `.c-list` and `.c-hero`, and `:97-110` for glass on the sheet.
   - `breakpoints.test.ts:59`.
   - Port the CSS to fit, or widen the tests by naming the care files (D1).
8. **Workers' `Intl` with `Asia/Manila` is unverified** (P:557). C3a's API test on workerd decides it before any island depends on it.
9. **D1 batches return no `meta`** (`worker/db/d1.ts:14`). Use `RETURNING` and check lengths. Never let a UNIQUE error escape, or it becomes a 500 (`router.ts:145-146`).
10. **Copy names.**
    - `src/content/care.ts` is the facility dictionary (`care.ts:7`). Use new export names.
    - `check-links` fails a public build that ships "My care", "Aking gamutan" or `/api/` anywhere (`check-links.mjs:30`, `:86-87`, `:137-143`).
    - `tests/unit/parity.test.ts:168-186`: keys must not collide in dictionaries an island merges.
11. **The browser harness.**
    - `serve-dist` can't parse `! Name` lines (`scripts/serve-dist.mjs:64-82`). That matters only for `/care/patients` (phase D) and is already listed as unverified (JR:214).
    - A real browser-to-Worker harness on one origin is phase F (P:1094-1107). C10 stubs the API.
12. **Migrations may change only until applied outside this Mac** (0004:10-11; 0005:8-9). None is planned.
13. **Heavy jobs share one lock with another project.**
    - One guarded job at a time: two `dist/` builds per build-visible slice, plus the API suite and Playwright.
    - Never clear `/tmp/kitamo-heavy.lock` (CLAUDE.md).
