-- My care, phase B: roles, consent, health workers, invitations, the sign-in guards and codes.
-- The SQL is MY-CARE-PLAN 3.2's, verbatim. Applied only to local D1s on this Mac so far.
-- Its foreign keys point at "user"(id), the library's table from 0001_auth.sql.
-- 23 Nov 2026, the lead's calls b and c: T24's count, a 'login' purpose and the index on
-- code_sends.sent_at are here rather than in a new file. The codes table is the spike's design.
-- Until a database outside this Mac has applied it, this file may still change. After that,
-- migrations are additive only: a change is a new file (plan 2.6).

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
