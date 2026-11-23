-- My care, phase C: the patient's record. The SQL is MY-CARE-PLAN 3.2's, verbatim. Written, not yet run.
-- Provisional until the consulting doctor answers (plan section 12), so [REVIEW]:
--   the stage codes stand for the preview's five names (decision 3, C6): screening "Checking
--   symptoms", testing "Getting tested", intensive "Treatment: first 2 months", continuation
--   "Treatment: months 3 to 6", done "Treatment completed"; the result kinds (C17); and
--   who may enter medicines and set the stage (decision 4).
-- Its foreign keys point at "user"(id), the library's table from 0001_auth.sql, generated once
-- the spike has run; if that file names the table or its id differently, these follow it.
-- The partial index on doses and the date CHECKs are among what the spike checks on a local D1.
-- Until a database outside this Mac has applied it, this file may still change. After that,
-- migrations are additive only: a change is a new file (plan 2.6).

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
