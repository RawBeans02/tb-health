# Phase E build plan: the privacy pack (My care)

> Written 23 Nov 2026 by the lead, who builds phase E. Read at 21e6f25 on `build/18-my-care-e`, a local branch cut from `build/18-my-care`. `P:` numbers are lines of `docs/MY-CARE-PLAN.md` at 21e6f25.

## TL;DR

- **Builds:**
  - the daily retention job;
  - the export (`GET /me/export`);
  - the deletion (`POST /me/delete`);
  - the account area's two controls;
  - a production gate while retention periods are placeholders;
  - tests that list every table from the schema, so a new table can't be forgotten.
- **Doesn't build:**
  - the privacy notice's text;
  - the DPO's contact;
  - the real retention periods.

  Decision 5 has them written with a DPO (P:1255), and the owner took that default on 21 Nov. Until then they're placeholders, and production refuses to run with them.
- **Needs the owner:** the account area's new lines (MC9, drafted by the lead) and the questions in section 4. The backend slices, E1 to E4, need neither.
- **Publishable from the first commit.** GitHub's `build/18-my-care` is one commit, 21e6f25, and every later commit on this line will be pushed as it is.
  - Keep out of every file and commit message: personal names, account or tool names, other projects' names, and home or scratch paths.
  - Grep each commit before making the next.

## 0. What binds every slice

- **Machine rules:**
  - `CLAUDE.md` in full.
  - Heavy jobs run one at a time through `_handoff/lowmem-run.sh`.
  - Put Node 22.23.4 first on PATH: the shell defaults to Node 20.
  - When the guard stops a full `npm test`, run it in batches with `--maxWorkers=1` and add the counts.
- **The public site:** with `TBPH_CARE` unset, the public `dist/` stays byte-identical to 9e48e7c's. E5 is the first slice that touches pages, so the check starts there.
- **Copy:** no string without a source. A source is the design, the content pack or an owner-approved entry (MC9).
- **Placeholders:** policy placeholders are named constants in `worker/retention.ts`, marked `PLACEHOLDER (decision 5)`.
- **Migrations are additive:** 0007 is new, and 0001 to 0006 don't change.
- **Review:** a fresh-context review of the export, the deletion and the access matrix, on the diff, before E5 is accepted.

## 1. Scope (P:1238: "Privacy pack: notice and consent slots, export, deletion, retention jobs, DPO contact")

### 1.1 What phase E builds

1. **Migration 0007:**
   - `login_guards.last_try_at`: when the last counted try came (P:550 says phase E adds it). Tries are counted before their PIN is checked, and a right PIN deletes the row or takes its try back, so a row that stays was left by wrong tries.
   - `profiles.last_seen_at`: a signed-in request sets it, at most once a day. The inactive-account rule (P:548) counts from it, because a long session can stay in use without a new log-in.
2. **The retention job:** daily, through the Worker's `scheduled` handler. It writes one `retention_purge` audit row per run.

   | Rows | Kept until | Source |
   |---|---|---|
   | The library's sessions | they expire | P:549 |
   | `codes` | they expire (5 minutes) | P:549 |
   | `code_sends` | 2 days (the caps look back 1 day) | `worker/codes.ts` |
   | `login_guards` | 30 days after the last wrong try, and not locked | P:550, placeholder |
   | `patient_codes` | 1 day after they expire or are used | the lead |
   | `invitations` (each holds a phone number) | 30 days after expiry, use or revoking | the lead, placeholder |
   | `share_tries` | 1 day after their hour, and not locked | the lead |
   | Patients' accounts unused for a period | 24 months, then deleted as in item 4 | P:548, placeholder |
   | `audit_log` | 24 months | P:551, placeholder; the plan names no period |

3. **The export, `GET /me/export` (P:715, P:1033), for anyone signed in, as 5.3 has it:**
   - **A patient's:** a JSON file of every row their record holds: the account (display name, language, phone number, when it was made), consents, the record's tables, and the shares with what the app shows of each health worker.
   - **A health worker's:** their profile, status and shares, and the entries they wrote, as ids and dates (P:715).
   - **An admin's:** their profile.
   - It never holds a hash, a token, a PIN or a code, and it's audited as `export`.
4. **The deletion, `POST /me/delete` (P:1035-1038):**
   - It takes the PIN again, and a wrong PIN counts toward the lock, as with `logout-all`.
   - Withdrawing consent and deleting are one action, audited as `consent_withdrawn` and `account_deleted`.
   - It deletes the library's user row, which cascades to the profile, consents, record, shares, codes, sessions and share tries.
   - It also deletes, in the same batch, what is keyed by the phone number:
     - its `codes` and `login_guards`;
     - any invitation for that number;
     - any library `verification` row for it.
   - `code_sends` (a hash and a time) stays until the job's 2-day purge, because the SMS caps need it.
   - `audit_log` keeps only random ids (T15).
5. **The production gate:** `misconfigured()` (T18) refuses production while any period in item 2 is a placeholder, and the job refuses to run there too.
6. **The account area's controls (E5):** inside My care's existing page, with no new page, so the precache stays at 60 of 61 files.

### 1.2 Slots left for the owner and the DPO

- **The privacy notice:**
  - In the alpha, the privacy link opens MC7's note in place.
  - In production it opens About's privacy section, a public page.
  - Its text is the DPO's. Changing it is a public release step, not this branch.
- **The DPO's contact,** and requests by email (P:1039).
- **The periods** marked placeholder in 1.1, item 2.

### 1.3 The lead's calls

- **Deleting asks for the PIN again.** A session left open on a shared phone can't delete a record.
- **Deletion is one D1 batch,** so it ends whole or not at all.
- **A health worker's rows in a deleted patient's record go with the record.** A deleted patient's id stays only in `audit_log`.
- **The export holds what the patient's own app shows, as stored.** It holds nothing about other patients, and no access log: requests for that go to the DPO (P:1039).
- **Both routes are SELF, as 5.3 has them (P:715-716).** A health worker's deletion keeps what they wrote in patients' records, with their id set to null. Their name stays where the record shows it: on check-ins and answers.

## 2. Slices in build order

| Slice | Work | Proof |
|---|---|---|
| E0 | This plan; the handoff's notes on the one-commit line and the phase D calls | grep for names and paths |
| E1 | 0007 and its writers: the guard's tries, `last_seen_at` at sign-up and on signed-in requests | unit tests on the real migrations; Worker `tsc` |
| E2 | The deletion's data layer, `worker/db/erase.ts`, which E3's job and E5's route share | a test that seeds every table in the schema and finds nothing of the person left except what 1.1 item 4 keeps |
| E3 | `worker/retention.ts`, the `scheduled` handler, the production gate | unit tests per rule; the hygiene test allows audit deletes in `retention.ts` only |
| E4 | The export's data layer | a test that seeds every table and checks each is exported or left out with a reason |
| E5 | The routes, `GET /me/export` and `POST /me/delete`, and their access matrix rows | API tests; fresh-context review of E2 to E5 |
| E6 | The account area's controls (needs MC9) | `test:care`; the public proof |
| E7 | Browser tests: download, delete, the sheet | `test:care` |
| E8 | Records: `docs/decisions.md` (MC9), the plan's open points, the handoff | full checks; grep |

## 3. Copy (MC9)

The design has no screen for downloading or deleting. The lead drafts every new line, in English and Filipino, for the owner's words. Nothing ships until the owner approves it. Phase E needs:
- the account area's heading;
- the download button and its line;
- the delete button and its line;
- the inactive-account line (EQ2);
- the delete sheet's title, body and the line offering the download first;
- the line shown after deletion.

Wrong PIN, offline and unavailable reuse lines already approved.

## 4. Questions for the owner, and what's built meanwhile

- **EQ1, health workers' own data:** answered by the plan itself. 5.3 gives both routes to SELF and says what a health worker's export holds, so it isn't a question.
- **EQ2, inactive accounts:** P:548 says the patient is told in the app before deletion. Someone who doesn't log in can't be told without SMS.
  - **Meanwhile:** the account area tells everyone up front, and deletion sends no later message.
  - **And, the lead's call meanwhile:** a patient with a live share isn't deleted for not using the app, because a health worker is following their record. The owner may want a different rule.
- **EQ3, the periods:** inactive accounts 24 months, the audit log 24 months, sign-in guards 30 days and invitations 30 days are placeholders. They stay until the DPO sets them, and production refuses to run until then.

## 5. Open after phase E

From the fresh-context review of E1 to E5, for the owner and the DPO rather than bugs:
- **A deleted health worker's shares go with their account.** Shares cascade, so the patient's export no longer shows that they shared with that worker. The audit log keeps `share_added` with ids only.
- **A health worker's name stays where a patient's record shows it** (1.3): on check-ins and answers.
- **Sessions past T3's limits stay until the library's 14-day expiry.** They're refused on use and hold no IP address or browser details.

- **For the DPO, through the owner:** the notice text, the DPO's contact, the periods, the breach team (T16) and the processing agreements (P:1106).
- **The cron:** the alpha's and production's Wrangler configs (owner items) need the daily cron, `0 18 * * *` (02:00 Manila), with logs off.
