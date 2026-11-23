// What the account page shows for each answer to a log-in (MY-CARE-PLAN 5.3; worker/routes/auth.ts
// postLogin; the plan's C7). The keys are src/content/account.ts's: the design's own errors
// (ePhone, ePin, eOtp), and the owner's slots for the ones no design file words (W19 to W21, W30).
import type { ApiError } from './api.ts';

export type LoginErrorKey = 'ePhone' | 'ePin' | 'eOtp' | 'eLogin' | 'eLocked' | 'eCodeNeeded' | 'eUnavailable' | 'eOffline';

/** The error to show for a refused log-in, and the fields to mark. */
export function loginError(status: number, error: ApiError): { key: LoginErrorKey; fields: ('phone' | 'pin' | 'code')[] } {
  if (status === 422 && error.fields) {
    // The first field the API names, in the form's order.
    if (error.fields.phone) return { key: 'ePhone', fields: ['phone'] };
    if (error.fields.pin) return { key: 'ePin', fields: ['pin'] };
    if (error.fields.code) return { key: 'eOtp', fields: ['code'] };
  }
  if (status === 401 && error.code === 'code_needed') return { key: 'eCodeNeeded', fields: ['code'] };
  if (status === 401 && error.code === 'invalid_login') return { key: 'eLogin', fields: [] };
  if (status === 429 && error.code === 'locked') return { key: 'eLocked', fields: [] };
  // No connection (W30's own line), or 503 paused or unavailable, 500, or an answer the page doesn't know.
  return { key: unavailable(status), fields: [] };
}

/** W30's two lines: no connection at all, or an API that answered with a failure. */
export const unavailable = (status: number): 'eOffline' | 'eUnavailable' => (status === 0 ? 'eOffline' : 'eUnavailable');

/** Whole minutes until a locked number can try again, from 429's Retry-After seconds. */
export const lockedMinutes = (retryAfter: number | undefined): number => Math.max(1, Math.ceil((retryAfter ?? 60) / 60));
