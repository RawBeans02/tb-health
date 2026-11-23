-- My care, phase C: the six record types added on 18 November. The SQL is MY-CARE-PLAN 3.2's,
-- verbatim. Written, not yet run.
-- Provisional until the consulting doctor answers (plan section 12), so [REVIEW]: the
-- complaint list and which two are flagged (C1; the flags aren't stored, they come from
-- worker/labels.ts), and the missed-dose reasons (C3).
-- Its foreign keys point at "user"(id), the library's table from 0001_auth.sql, generated once
-- the spike has run, and at 0002's workers and 0004's patients.
-- Until a database outside this Mac has applied it, this file may still change. After that,
-- migrations are additive only: a change is a new file (plan 2.6).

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
