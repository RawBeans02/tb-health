-- My care, phase B: the audit log. The SQL is MY-CARE-PLAN 3.2's, verbatim. Applied only to local D1s.
-- 23 Nov 2026: 'name_changed' added (the lead's call on http-A11), before any database outside
-- the builder's Mac applied it.
-- 23 Nov 2026: 'share_code_replaced' added (phase D, DB12: a health worker replacing their
-- code), before any database outside the builder's Mac applied it.
-- No foreign keys: audit rows outlive accounts and keep only random ids (plan 3.2, T15).
-- The append-only trigger needs D1 to run triggers, which the spike checks on a local D1
-- (plan 3.1); only the retention job deletes rows (plan 3.2), and a test checks that.
-- Until a database outside this Mac has applied it, this file may still change. After that,
-- migrations are additive only: a change is a new file (plan 2.6).

CREATE TABLE audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  at         INTEGER NOT NULL,
  actor_id   TEXT,                  -- no foreign key: rows outlive accounts, as random ids
  actor_role TEXT NOT NULL CHECK (actor_role IN ('patient', 'worker', 'admin', 'system')),
  patient_id TEXT,                  -- whose record, if any
  action     TEXT NOT NULL CHECK (action IN (
    'signup', 'login', 'login_failed', 'locked', 'logout', 'logout_all', 'pin_reset',
    'consent_agreed', 'consent_withdrawn', 'export', 'account_deleted',
    'share_added', 'share_revoked', 'patient_code_issued', 'patient_code_redeemed', 'share_code_replaced',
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
