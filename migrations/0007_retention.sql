-- My care, phase E: two columns the retention job (worker/retention.ts) reads (MY-CARE-PLAN 3.4).
-- Applied only to local D1s so far. Additive, as every migration is from here (plan 2.6).

-- When the last counted try came. Every try is counted before its PIN is checked, and a right PIN
-- deletes the row or takes its try back, so a row that stays was left by wrong tries. The job
-- deletes a row some days after this, once it isn't locked (3.4's placeholder: 30 days).
ALTER TABLE login_guards ADD COLUMN last_try_at INTEGER;

-- When the account was last used: a signed-in request sets it, at most once a day. A patient's
-- account unused for the inactive period is deleted (3.4's placeholder: 24 months). Rows made
-- before this file count from when they were made.
ALTER TABLE profiles ADD COLUMN last_seen_at INTEGER;
UPDATE profiles SET last_seen_at = created_at WHERE last_seen_at IS NULL;
CREATE INDEX profiles_last_seen ON profiles (role, last_seen_at);
