// A PatientScope can't be made outside worker/access.ts (MY-CARE-PLAN 5.5, 8.1; http-A10; DB4).
// The Worker's type check (`npx tsc -p worker/tsconfig.json`, which includes this folder) must
// refuse each line marked @ts-expect-error: if one of them type-checks, tsc fails on the unused
// directive. hygiene.test.ts's text search for "as PatientScope" in worker/ stays beside it.
import { describe, expect, it } from 'vitest';
import type { PatientScope } from '../../../worker/access.ts';
import type { Db } from '../../../worker/db/d1.ts';
import { liveShares } from '../../../worker/db/sharing.ts';

describe('PatientScope (5.5)', () => {
  it('is refused as a plain object, a look-alike type, or a bare id', () => {
    const db = {} as Db;
    // @ts-expect-error a plain object has no brand
    const plain: PatientScope = { patientId: 'made-up-patient' };
    const lookAlike: { readonly patientId: string } = { patientId: 'made-up-patient' };
    // @ts-expect-error an object of a look-alike type isn't one either
    const passed = () => liveShares(db, lookAlike);
    // @ts-expect-error nor is the bare id
    const bare = () => liveShares(db, 'made-up-patient');
    expect([plain, typeof passed, typeof bare]).toHaveLength(3);
  });
});
