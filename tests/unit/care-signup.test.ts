// Sign-up's request and refusals (src/lib/care/signup.ts; the plan's C11): the notice version is
// the Worker's, and each refusal goes back to the step that owns its field, with a key the
// account dictionary has.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { account } from '../../src/content/account.ts';
import { NOTICE_VERSION, signupError } from '../../src/lib/care/signup.ts';

describe('sign-up (C11)', () => {
  it("agrees to the notice version the Worker checks (worker/routes/auth.ts)", () => {
    expect(readFileSync('worker/routes/auth.ts', 'utf8')).toMatch(new RegExp(`export const NOTICE_VERSION = '${NOTICE_VERSION}';`));
  });

  it('sends each refusal back to the earliest step that owns a failing field', () => {
    const cases = [
      [422, { code: 'validation', fields: { display_name: 'required' } }, 1, 'eName', ['name']],
      [422, { code: 'validation', fields: { display_name: 'too_long' } }, 1, 'eNameInvalid', ['name']],
      [422, { code: 'validation', fields: { invite_code: 'required' } }, 1, 'eCode', ['invite']],
      [422, { code: 'validation', fields: { invite_code: 'invalid' } }, 1, 'eInvite', ['invite']],
      [422, { code: 'validation', fields: { phone: 'invalid' } }, 2, 'ePhone', ['phone']],
      [422, { code: 'validation', fields: { code: 'invalid' } }, 3, 'eOtp', ['code']],
      [422, { code: 'validation', fields: { pin: 'invalid' } }, 4, 'ePin', ['pin']],
      [422, { code: 'validation', fields: { pin: 'common' } }, 4, 'ePinCommon', ['pin']],
      [422, { code: 'validation', fields: { consent: 'required' } }, 5, 'eConsent', ['consent']],
      [422, { code: 'validation', fields: { adult: 'required' } }, 5, 'eAdult', ['adult']],
      // Several at once: the earliest step's.
      [422, { code: 'validation', fields: { adult: 'required', pin: 'common', phone: 'invalid' } }, 2, 'ePhone', ['phone']],
      [401, { code: 'invalid_code' }, 3, 'eCodeInvalid', ['code']],
      [409, { code: 'phone_taken' }, 2, 'ePhoneTaken', ['phone']],
    ] as const;
    for (const [status, error, step, key, fields] of cases) {
      expect(signupError(status, error), `${status} ${JSON.stringify(error)}`).toEqual({ step, key, fields });
      expect(account, key).toHaveProperty(key);
    }
  });

  it('stays where it is for what no step can fix', () => {
    for (const [status, error] of [
      [422, { code: 'validation', fields: { role: 'invalid' } }],
      [500, { code: 'signup_incomplete' }],
      [503, { code: 'paused' }],
    ] as const) {
      expect(signupError(status, error)).toEqual({ step: null, key: 'eUnavailable', fields: [] });
    }
    expect(signupError(0, { code: 'network' })).toEqual({ step: null, key: 'eOffline', fields: [] });
  });
});
