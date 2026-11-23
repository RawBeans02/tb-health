// The reviewed lists (MY-CARE-PLAN 2.4, 4.3), as codes. [REVIEW]: every list here waits for
// the consulting doctor (plan section 12):
// - the stages: decision 3's five names, provisional until the doctor confirms (C6);
// - the complaint list, and which two are flagged (C1);
// - the reasons for a missed dose (C3);
// - the result kinds (C17).
// Their wording, in English and Filipino, is the design's (design/v8/tbph-care.js and
// MyCare.dc.html) and lives in src/content with the rest of the care copy. The flagged list
// stays here, on the server: nothing in src/ imports this file, so no page ships it (plan 2.4,
// B17). Each list matches its migration's CHECK; tests/unit/care/labels.test.ts compares them.

/** design/v8/tbph-care.js:8; migrations/0004_record.sql stage CHECK. */
export const STAGES = ['screening', 'testing', 'intensive', 'continuation', 'done'] as const;
export type Stage = (typeof STAGES)[number];

/** How I feel (tbph-care.js:10; 0005 feeling_items CHECK). 'fine' is only ever alone (plan 5.3). */
export const FEELINGS = ['fine', 'nausea', 'appetite', 'joint', 'rash', 'tingling', 'dizzy', 'yellow', 'vision', 'other'] as const;
export type Feeling = (typeof FEELINGS)[number];

/** The flagged complaints (tbph-care.js:11; HANDOFF.md, C1). Worked out when read, so a change follows the doctor's review. */
export const FLAGGED: readonly Feeling[] = ['yellow', 'vision'];

/** Why a dose was missed (tbph-care.js:12; 0005 missed_reasons CHECK). */
export const MISSED_REASONS = ['forgot', 'unwell', 'ranout', 'away', 'other'] as const;
export type MissedReason = (typeof MISSED_REASONS)[number];

/** What a result is (MyCare.dc.html KIND; 0004 results CHECK). */
export const RESULT_KINDS = ['xpert', 'smear', 'xray', 'other'] as const;
export type ResultKind = (typeof RESULT_KINDS)[number];

/** Whether the household has been checked for TB (tbph-care.js LABELS.checked; 0005 households CHECK). */
export const HOUSEHOLD_CHECKED = ['all', 'some', 'none'] as const;
export type HouseholdChecked = (typeof HOUSEHOLD_CHECKED)[number];

/** How a health worker reached the patient (tbph-care.js:13; 0005 check_ins CHECK). Phase D's. */
export const CHECK_IN_HOWS = ['call', 'text', 'visit'] as const;
export type CheckInHow = (typeof CHECK_IN_HOWS)[number];

/** A missed day can be explained for this many days back, today included (plan 5.3, 4.3). */
export const WINDOW_DAYS = 7;

// The "needs a check-in" rule's windows and count (plan 4.3; worker/rule.ts). [REVIEW]: each is
// the prototype's (design/v8/tbph-care.js reason()), provisional until the doctor answers.

/** W, the missed-days window: the Manila dates from today minus 6 to today (C8: or the 7 finished days before today). */
export const RULE_DAYS = 7;

/** Missed days in W that raise the rule (C4). */
export const RULE_MISSED = 2;

/** The flag window: today and the two days before (C10). */
export const FLAG_DAYS = 3;

/** The complaints a health worker sees: those of the last 7 days, today included (tbph-care.js reason(), unwell). */
export const COMPLAINT_DAYS = 7;

/**
 * Which reviewed complaint list a feeling was saved against (feelings.list_version): the
 * design drop's version, until the doctor's review gives the list one of its own (the
 * builder's default, B26, put to the lead on 23 Nov 2026).
 */
export const LIST_VERSION = 'tbph-2026-11-18d';
