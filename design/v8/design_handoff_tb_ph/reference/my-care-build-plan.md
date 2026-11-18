# TB PH "My care": build plan for Cloudflare

Requested by Dra. on 17 November 2026: accounts, so people can record their consultations, stage, medicines, the time to take them, and results, and so their doctor can see how they are doing.

**How to use this file**
1. Unzip `TB-PH-design-v3-for-claude-code.zip` into the repo's `design/v8/`. Its `README.md` says what to read first.
2. Save this file as `docs/my-care-plan.md`.
3. Paste the prompt at the end into the TB Health lead's Claude Code session.

## 1. What version 1 does

- **Accounts.** Patients sign up themselves. Health workers join by invitation only.
- **A patient's record:**
  - their stage
  - medicines, with the time for each
  - a daily "taken" mark
  - consultations
  - results
  - the next visit
- **Sharing.** A patient adds a health worker's code. That health worker then sees the record, and the patient can stop sharing at any time.
- **The health worker's view:**
  - a patient list with whoever needs a check-in first
  - a patient's detail
  - adding a note
  - updating the stage
- **Later, not now:** medical background, reminders, photos of results, the Android and iOS apps.

The design reference is a working preview with sample data:
- Pages: `MyCare.dc.html`, `Account.dc.html`, `Doctor.dc.html`.
- Logic: `tbph-care.js` holds the rules to port:
  - today's doses
  - the last-n-days record
  - treatment progress
  - the "needs a check-in" rule: two missed days in the last seven

## 2. What this changes about the site

- **The privacy promise:** TB PH has promised no accounts and that nothing leaves the device. That promise ends with this feature. Before launch, the owner must supply:
  - the About privacy text
  - the consent wording
  - the footer line
- **Public pages:** these stay static and fast. Only the My care pages and the API need a server.
- **The phone tab bar:** five tabs: Find care, Check, Learn, Data, My care. The owner asked on 18 Nov 2026 for "The data" to keep its tab.

## 3. Architecture on Cloudflare

- **Hosting:** the site is already on Cloudflare Pages. Pages server routes can use a D1 database through a binding, so the feature can be added without rebuilding the site. Cloudflare now recommends Workers with static assets for new projects and publishes a migration guide. The plan should say whether to migrate now or later.
- **Database:** D1 (SQLite) for records. R2 comes later for photos of results.
- **Accounts:** use a maintained library, not hand-written security code. Better Auth runs on Workers with D1 through Drizzle or Kysely. It has plugins for:
  - phone-number sign-in with an SMS code
  - roles and invitations
  - bearer tokens for the future mobile apps
- **Sessions:** on the web, sessions live in Secure, HttpOnly, SameSite cookies.
- **Abuse protection:** Turnstile and rate limits on sign-up, log-in and code requests.
- **API first:** every screen reads and writes through a JSON API under `/api/`. The Android and iOS apps will use the same API.

## 4. Data model (D1)

| Table | Holds |
|---|---|
| `users` | id, role (patient, worker, admin), name, phone, created_at |
| `consents` | user_id, notice_version, agreed_at, withdrawn_at |
| `patients` | user_id, stage, started_on, months, next_visit_date, next_visit_place, updated_at |
| `medicines` | id, patient_id, name, amount, note, set_by, active |
| `medicine_times` | medicine_id, time |
| `doses_taken` | patient_id, medicine_id, date, time, taken_at (one row per dose) |
| `consultations` | id, patient_id, date, place, seen_by, notes, next_visit, author_user_id |
| `results` | id, patient_id, date, kind, text, author_user_id |
| `workers` | user_id, facility_id, code, verified_by, verified_at |
| `shares` | patient_id, worker_user_id, since, revoked_at |
| `feelings` | patient_id, date, recorded_at (a time, not just a date), items (from a fixed list), note |
| `missed_reasons` | patient_id, date, reason (from a fixed list) |
| `weights` | patient_id, date, kg |
| `questions` | id, patient_id, asked_on, text, answer, answered_by, answered_on |
| `households` | patient_id, total, under_5, checked (all, some, none). Counts only, never names |
| `check_ins` | id, patient_id, at (a time, not just a date), how (call, text, visit), note, worker_user_id |
| `audit_log` | id, at, actor_user_id, patient_id, action |

Dates are stored as ISO dates in Philippine time. Nothing is hard-deleted except through the account-deletion flow.

## 5. Who can see what

- **Server-side checks:** every API route checks the session on the server. An id sent by the browser is never trusted on its own.
- **Patients** reach only their own record.
- **Health workers** reach only patients with an active share. Every time one opens a patient's record, the audit log records it.
- **Admins** send and approve invitations. They have no access to records.
- **Authorship:** each stage change, medicine, note and result records who entered it.

## 6. Privacy and security

This section is not legal advice. Confirm it with a data protection officer or counsel.

Under the Data Privacy Act (RA 10173), health data is sensitive personal information.

**Legal duties:**
- **Consent** is explicit and recorded with its version and time. A user can withdraw it.
- **Data protection officer:** designate one before launch.
- **Registration:** register the system with the National Privacy Commission once it holds sensitive personal information of 1,000 people. Registering sooner is safer.
- **Breach notice:** a qualifying breach must be reported to the Commission and to the people affected within 72 hours.
- **Privacy impact assessment:** complete one before launch.
- **User rights:** a user can export their record and delete their account.

**Engineering rules:**
- **Collect only what is listed in section 4.** No location, no ID numbers.
- **Preview and test databases hold synthetic data only.** Real records never appear in logs or analytics.
- **The service worker never caches API responses or signed-in pages.** Logging out clears anything stored on the device.
- **Before any real record is stored,** each of these has a named owner:
  - backups
  - who holds Cloudflare access
  - an incident runbook

## 7. Clinical safety

- **The app records; it does not prescribe.**
  - It gives no dose suggestions and no interpretation of results.
  - Medicine names and amounts are typed exactly as prescribed.
- **"Needs a check-in"** is a prompt for a health worker to follow up. It is not a diagnosis.
  - It is raised by two missed days in the last seven, or by a flagged complaint in the last three days.
  - A check-in logged afterwards clears it. The real build compares times, not dates: a check-in at 9 a.m. must not clear a complaint reported at 3 p.m. the same day.
- **Complaints:** the list a patient picks from, which ones are flagged, and the two guidance lines are clinical content. They ship only as Dra. approves them.
- **Household:** the app keeps counts only. It never stores the names or details of the people a patient lives with.
- **No silent changes:** when an entry can't be right, the form says so. It never changes what the person typed without telling them.
- **Dra. reviews** the stage names, the check-in rule and every line of copy.
- **Every signed-in page** keeps the emergency line: call 911 or go to the nearest emergency room.

## 8. Phases

| Phase | Work |
|---|---|
| A | Plan, threat model, data model and API contract. Stop for the owner's approval. |
| B | Accounts: sign-up, log-in, roles, invitations, recorded consent. |
| C | The patient's record: API and the My care page. |
| D | Sharing, the health worker's view, the audit log. |
| E | Privacy pack: slots for the notice and consent copy, export, deletion, DPO contact. |
| F | Tests (see below). |

**Phase F tests:**
- an authorization test for every route, including cross-account attempts
- rate limits
- end-to-end runs at 320 and 390px in English and Filipino
- accessibility

## 9. Alpha now, official accounts later

The alpha runs on the owner's personal GitHub and Cloudflare accounts. After approvals and testing, the repository and the hosting move to the official Amazing Labs accounts (`amazinglabs` on GitHub, and its Cloudflare account).

**The rule for the alpha: no real patient data.**
- **Test data only:** the alpha holds test accounts and synthetic records. Every signed-in page carries a banner saying so.
- **Closed sign-up:** sign-up is limited to an allow-list of testers' mobile numbers, so strangers can't create accounts.
- **Why:** until the handover there is no official organisation, data protection officer or registration behind the system. Real health records in a personal account would make the owner personally responsible for them.

**Build it so the move is a redeploy, not a rescue.**
- **Everything lives in the repository:** the Cloudflare configuration, the database migrations and the seed scripts. Nothing is set up only by clicking in a dashboard.
- **Runbook:** `docs/RUNBOOK.md` lists every resource and every secret by name.
- **Environment config:** account ids, database ids, domains and keys come from environment configuration, with one set per environment (alpha and production). None are written into the code.
- **Disposable alpha database:** production starts empty in the organisation's account, and nothing is carried over from the alpha.
- **Preview address:** the alpha runs on a preview address and is marked `noindex`.
- **Real domain:** the organisation registers and holds the real domain from the start. The domain fixes the installed app's identity, so testers reinstall after the move.

**At the handover**
- **GitHub:** transfer the repository to the organisation.
  - Issues, pull requests, webhooks, secrets and deploy keys go with it, and old links redirect.
  - Before the transfer, delete or replace every secret that belongs to a personal account, such as Cloudflare tokens and SMS keys.
  - Don't reuse the old repository name afterwards, or the redirects stop working.
  - Check the organisation's plan first: a private repository moved to a free organisation loses protected branches.
- **Cloudflare:** projects and databases belong to one account, so create them fresh in the organisation's account from the repository, following the runbook.
  - Set new secrets. A new session secret signs everyone out, which is fine for an alpha.
  - Create new Turnstile keys.
  - Point the domain at the new deployment. Cloudflare's documented account-to-account move covers domains only, and DNS records and certificates are recreated there.
- **Other services:** the SMS provider and any other outside service are opened under the organisation, not moved from a personal account.
- **People:** organisation accounts use two-factor sign-in and the least access each person needs.
- **After the move:**
  - Run the whole test suite, including the authorization tests, against production before any real person uses it.
  - Then delete the alpha database and revoke the alpha tokens.

## 10. Decisions the owner needs to make

1. **Log-in method.** Recommended: mobile number with an SMS code at sign-up, then a 6-digit PIN for daily use. This needs an SMS provider and a budget per message. The alternative is an emailed code.
2. **Health worker verification:** who approves a health worker, and how they are verified.
3. **Stage names:** the exact list, confirmed with Dra. The preview uses:
   - Checking symptoms
   - Getting tested
   - Treatment: first 2 months
   - Treatment: months 3 to 6
   - Treatment completed
4. **Who may enter medicines:** health workers only, or patients too. The preview allows both and labels who entered each.
5. **Privacy ownership:** the data protection officer, the privacy notice, the consent wording, and how long records are kept.
6. **Under-18s:** whether they may have accounts, and how a guardian consents.
7. **Tab bar:** decided 18 Nov 2026. "The data" keeps its tab and "My care" is the fifth.
8. **Complaints and reasons:** Dra. confirms the complaint list, which complaints are flagged, the guidance lines, and the reasons offered for a missed dose.
9. **Handover:** when the move to the official accounts happens (recommended: before the first real patient), and who at Amazing Labs holds admin access to its GitHub organisation and Cloudflare account.

## 11. Sources

- Cloudflare, Workers static assets and the Pages comparison: https://developers.cloudflare.com/workers/static-assets/
- Flavio Copes, "Cloudflare Pages vs Workers": https://flaviocopes.com/cloudflare-pages-vs-workers/
- Better Auth: https://www.better-auth.com/docs
- Law.asia, "A comparison of data protection laws: Philippines": https://law.asia/philippines-data-protection-laws/
- DLA Piper, "Data Protection in the Philippines": https://www.dlapiperdataprotection.com/index.html?t=law&c=PH
- GitHub Docs, "Transferring a repository": https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository
- Cloudflare Docs, "Move a domain between Cloudflare accounts": https://developers.cloudflare.com/fundamentals/manage-domains/move-domain/

---

## Prompt for the TB Health lead

You're the TB Health lead, and I'm the owner. Dra. asked for a new feature and I approve it in principle: accounts and a "My care" record, as described in `docs/my-care-plan.md`. The design preview is in `design/v8/` (`MyCare.dc.html`, `Account.dc.html`, `Doctor.dc.html`, `tbph-care.js`).

Record this in `docs/decisions.md` as "17 November 2026, owner": My care is approved in principle, phase A only. Also record: the alpha is hosted on my personal GitHub and Cloudflare accounts and holds synthetic data only. It moves to the official Amazing Labs accounts after approvals and testing, as section 9 describes.

Then add the nine open decisions from section 10 to your question list, and ask me the ones that block phase B.

Then have the builder do **phase A only**, on `plan/my-care`. It writes `docs/MY-CARE-PLAN.md` with:
- the architecture choice: stay on Pages with server routes, or move to Workers with static assets
- the D1 schema and migrations
- the API contract, with the access rule for every route
- a threat model
- the test plan
- the alpha and production environments, a first `docs/RUNBOOK.md`, and the handover checklist from section 9
- what it needs from me

It writes no code that stores data, creates no Cloudflare resources and adds no SMS or email service until I approve the plan and answer decisions 1 to 6. No real patient data goes into the alpha at any point. The stop rules from before still apply.
