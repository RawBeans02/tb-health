// The privacy notice and consent text in force (consents.notice_version), on their own so that
// worker/env.ts can check them without loading the routes: routes/auth.ts holds sign-up to this
// version, and env.ts refuses production while it is a draft (T18).

/**
 * The privacy notice and consent text sign-up agrees to (consents.notice_version). A placeholder
 * until decision 5's notice exists (the lead, 23 Nov 2026); sign-up must send this exact value.
 */
export const NOTICE_VERSION = 'care-draft-1';

/**
 * How a draft's version starts: the design's consent wording, which the alpha marks as a draft
 * (decision MC6), and any later draft. The final version never starts with it (the lead's rule,
 * 2 Dec 2026). Production refuses to run while the version in force is a draft (worker/env.ts,
 * decisions MC6 and MC7), until decision 5's final wording comes with a version of its own here.
 */
export const NOTICE_DRAFT_PREFIX = 'care-draft-';

/** Whether a notice version is a draft's. */
export const isDraftNotice = (version: string): boolean => version.startsWith(NOTICE_DRAFT_PREFIX);
