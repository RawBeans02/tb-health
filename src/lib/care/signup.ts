// Sign-up's one request and where its refusals go (MY-CARE-PLAN 5.3; worker/routes/auth.ts
// postSignup; the plan's C11; Account.dc.html:189-206). The design checks each step before Next;
// the API checks everything at once at the end, so a refusal sends the person back to the earliest
// step that owns a failing field, with everything they typed kept.
import type { ApiError } from './api.ts';
import { unavailable } from './login.ts';

/** The notice the person agrees to (worker/routes/auth.ts NOTICE_VERSION; tests/unit/care-signup.test.ts ties them). */
export const NOTICE_VERSION = 'care-draft-1';

export type Step = 1 | 2 | 3 | 4 | 5;

/** The account dictionary's keys for sign-up's errors: the design's, and the owner's (W16, W23 to W27, W30). */
export type SignupErrorKey =
  | 'eName'
  | 'eNameInvalid'
  | 'eCode'
  | 'eInvite'
  | 'ePhone'
  | 'ePhoneTaken'
  | 'eOtp'
  | 'eCodeInvalid'
  | 'ePin'
  | 'ePinCommon'
  | 'eConsent'
  | 'eAdult'
  | 'eUnavailable'
  | 'eOffline';

export type SignupField = 'name' | 'invite' | 'phone' | 'code' | 'pin' | 'consent' | 'adult';

/** Each field the API names, in step order: its step, its error, and the page's field. */
const FIELDS: readonly { api: string; step: Step; field: SignupField; key: (reason: string) => SignupErrorKey }[] = [
  { api: 'display_name', step: 1, field: 'name', key: (reason) => (reason === 'required' ? 'eName' : 'eNameInvalid') },
  { api: 'invite_code', step: 1, field: 'invite', key: (reason) => (reason === 'required' ? 'eCode' : 'eInvite') },
  { api: 'phone', step: 2, field: 'phone', key: () => 'ePhone' },
  { api: 'code', step: 3, field: 'code', key: () => 'eOtp' },
  { api: 'pin', step: 4, field: 'pin', key: (reason) => (reason === 'common' ? 'ePinCommon' : 'ePin') },
  { api: 'consent', step: 5, field: 'consent', key: () => 'eConsent' },
  { api: 'adult', step: 5, field: 'adult', key: () => 'eAdult' },
];

export interface SignupError {
  /** The step to go back to; null stays where it is (an error no step can fix). */
  step: Step | null;
  key: SignupErrorKey;
  fields: SignupField[];
}

/** Where a refused sign-up goes (the map's section 4, "Where each sign-up error goes"). */
export function signupError(status: number, error: ApiError): SignupError {
  if (status === 422 && error.fields) {
    for (const f of FIELDS) {
      const reason = error.fields[f.api];
      if (reason) return { step: f.step, key: f.key(reason), fields: [f.field] };
    }
  }
  // A wrong, expired or used code, or a number off the alpha's list (T20: one answer for all).
  if (status === 401 && error.code === 'invalid_code') return { step: 3, key: 'eCodeInvalid', fields: ['code'] };
  if (status === 409 && error.code === 'phone_taken') return { step: 2, key: 'ePhoneTaken', fields: ['phone'] };
  // No connection (eOffline), or 500, 503, or a field the page never sends wrong (role, lang, unknown keys).
  return { step: null, key: unavailable(status), fields: [] };
}
