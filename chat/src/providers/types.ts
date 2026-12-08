/** A provider sees one question and names one passage ID, or "none". */
export interface Provider {
  readonly name: 'claude' | 'stub';
  /**
   * May return anything; the Worker keeps only an ID that exists. A `Stop` means the model stopped
   * without picking. Throws on a provider error, a `ProviderFailure` when it knows the reason.
   */
  pick(question: string): Promise<unknown>;
}

/**
 * Why a call failed, the only detail the Worker passes on (follow-up brief, "reason"): never the
 * provider's message, status code or request ID.
 *   key      401 or 403
 *   request  400, 404, 413 or 422 (a 400 is also "no credit" or "spend limit reached")
 *   limit    429
 *   busy     5xx, 529 included
 *   timeout  no answer in time
 *   network  no connection
 *   other    anything else
 */
export const ERROR_REASONS = ['key', 'request', 'limit', 'busy', 'timeout', 'network', 'other'] as const;
export type ErrorReason = (typeof ERROR_REASONS)[number];

/**
 * Why a "none" came from a stop, not a pick:
 *   refusal     the model declined (stop reason "refusal")
 *   cut_off     any other stop that isn't end_turn (max_tokens and the rest)
 *   unreadable  the reply ended normally but isn't a passage ID or "none"
 */
export const STOP_REASONS = ['refusal', 'cut_off', 'unreadable'] as const;
export type StopReason = (typeof STOP_REASONS)[number];

/** A provider error with its reason, and nothing else from the provider. */
export class ProviderFailure extends Error {
  readonly reason: ErrorReason;
  constructor(reason: ErrorReason) {
    super(`provider failure: ${reason}`);
    this.name = 'ProviderFailure';
    this.reason = reason;
  }
}

/** The model stopped without picking. A class, so no reply text can pass for one. */
export class Stop {
  readonly reason: StopReason;
  constructor(reason: StopReason) {
    this.reason = reason;
  }
}
