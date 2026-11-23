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
