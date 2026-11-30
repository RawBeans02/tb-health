// The longest text the API takes in each sheet's fields (worker/routes/care.ts, worker/routes/
// auth.ts, worker/routes/patients.ts; the plan's W5 table), for W5's and W27's {max}. tests/unit/care-client.test.ts reads
// them out of the Worker's handlers, so they can't drift apart. The page never cuts text at a
// limit (no maxlength: pasted text would be cut without a word); the API's too_long says so.
export const LIMITS = {
  medicine: { name: 80, amount: 60, note: 120 },
  consultation: { place: 120, seen_by: 80, notes: 2000 },
  result: { text: 500 },
  feeling: { note: 500 },
  question: { text: 500 },
  signup: { display_name: 60 },
  // My patients' sheets (phase D; W42).
  workerNote: { notes: 2000 },
  checkIn: { agreed: 1000 },
  answer: { answer: 1000 },
} as const;

/** Where each limit is checked in the Worker: the handler, or the field check it shares (medicineFields: the patient's and a health worker's route). */
export const HANDLERS: Record<keyof typeof LIMITS, string> = {
  medicine: 'medicineFields',
  consultation: 'postConsultation',
  result: 'postResult',
  feeling: 'postFeeling',
  question: 'postQuestion',
  signup: 'postSignup',
  workerNote: 'postNote',
  checkIn: 'postCheckIn',
  answer: 'postAnswer',
};

/**
 * The retention job's inactive period in months, for W65's {months} (MC9): RETENTION.inactiveMs in
 * worker/retention.ts, a placeholder until the DPO sets it (decision 5). tests/unit/care-client.test.ts
 * holds the two together.
 */
export const INACTIVE_MONTHS = 24;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Each role's idle limit, in ms: SESSION_LIMITS' idleMs in worker/sessions.ts (MY-CARE-PLAN T3).
 * A signed-in page clears itself once its role's limit has passed since the API last answered it
 * (T12; review TB-R18; src/lib/care/idle.ts). tests/unit/care/idle.test.ts holds these to the Worker's.
 */
export const SESSION_IDLE_MS = { patient: 14 * DAY, worker: 8 * HOUR, admin: HOUR } as const;

/**
 * Each role's absolute limit, in ms: SESSION_LIMITS' maxMs in worker/sessions.ts. A page applies it
 * only when it saw the session start: the account page, after its own log-in or sign-up.
 */
export const SESSION_MAX_MS = { patient: 30 * DAY, worker: 7 * DAY, admin: HOUR } as const;

/** How often the account library refreshes a session, at most: LIBRARY_SESSION.updateAge in worker/sessions.ts, in ms. */
export const SESSION_REFRESH_MS = 5 * MINUTE;
