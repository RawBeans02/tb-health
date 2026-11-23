-- My care, phase D: sharing. shares and patient_codes are MY-CARE-PLAN 3.2's SQL, verbatim.
-- Two additions, against plan 3.2 (phase D's plan, D2):
--   patient_codes_patient, so issuing a new code can expire the patient's unused ones (5.3, DB8);
--   share_tries, the sharing-code counts that 5.4 keeps in D1 and 3.2 has no table for (DB7).
-- And two indexes on 0005's tables, which a patient's own page and a health worker's record read
-- by patient (5.6, 8.2): without them each read scans every patient's weights and reasons.
-- Its foreign keys point at 0001's "user", 0002's workers and 0004's patients.
-- Until a database outside this Mac has applied it, this file may still change. After that,
-- migrations are additive only: a change is a new file (plan 2.6).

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
CREATE INDEX patient_codes_patient ON patient_codes (patient_id);

-- Sharing-code tries per account (5.4): 10 previews or redeems an hour; 5 failed redeems in a
-- row lock redeeming for an hour. Counted before the code is checked, in one statement each,
-- as login_guards counts PIN tries. Holds no code.
CREATE TABLE share_tries (
  user_id      TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  hour_start   INTEGER NOT NULL,           -- when the counted hour began
  tries        INTEGER NOT NULL CHECK (tries >= 0),
  failures     INTEGER NOT NULL DEFAULT 0 CHECK (failures >= 0),
  locked_until INTEGER                     -- redeeming refused until then
);

CREATE INDEX weights_patient ON weights (patient_id, weighed_on);
CREATE INDEX missed_reasons_patient ON missed_reasons (patient_id, missed_on);
