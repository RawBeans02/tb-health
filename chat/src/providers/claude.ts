// Claude picks the passage (decision V42, quote mode; decision 1: Claude is the provider).
// Called only from the deployed Worker, through the official TypeScript SDK, with the key from the
// Worker's ANTHROPIC_API_KEY secret. The model ID, request shape and structured-output format come
// from the claude-api skill (Claude Opus 5.5; JSON outputs through output_config.format).
import Anthropic from '@anthropic-ai/sdk';
import { INSTRUCTIONS } from '../instructions.ts';
import { answerIds, passages } from '../passages.ts';
import { ProviderFailure, Stop, type ErrorReason, type Provider } from './types.ts';

export const MODEL = 'claude-opus-5-5';

/** The instructions and every passage: the same bytes on every request, so the prefix caches. */
export const SYSTEM = `${INSTRUCTIONS}

<passages>
${passages.map((p) => `<passage id="${p.id}">\n<en>${p.en}</en>\n<fil>${p.fil}</fil>\n</passage>`).join('\n')}
</passages>`;

/** The reply's shape: one ID from the list, or "none". */
export const FORMAT = {
  type: 'json_schema',
  schema: {
    type: 'object',
    properties: { passage_id: { type: 'string', enum: [...answerIds] } },
    required: ['passage_id'],
    additionalProperties: false,
  },
} as const;

/**
 * The request. No history, no tools, no web search: the instructions, the passages and the one
 * question. Thinking stays adaptive (Claude Opus 5.5 can't turn it off) at low effort, with room
 * in max_tokens. fallbacks "default" re-runs a request a safety classifier declines on the model
 * Anthropic recommends for that category, inside the same call.
 */
export function buildRequest(question: string): Anthropic.Beta.MessageCreateParamsNonStreaming {
  return {
    model: MODEL,
    max_tokens: 8000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: `<question>\n${question}\n</question>` }],
    output_config: { effort: 'low', format: FORMAT },
  };
}

/**
 * The reply's passage ID, or a Stop with its reason: "refusal" for a refusal, "cut_off" for any
 * other stop that isn't end_turn, and "unreadable" for a finished reply that isn't the JSON asked for.
 */
export function readReply(message: Anthropic.Beta.BetaMessage): unknown {
  if (message.stop_reason === 'refusal') return new Stop('refusal');
  if (message.stop_reason !== 'end_turn') return new Stop('cut_off');
  const text = message.content.map((block) => (block.type === 'text' ? block.text : '')).join('');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return new Stop('unreadable');
  }
  const id = typeof parsed === 'object' && parsed !== null ? (parsed as { passage_id?: unknown }).passage_id : undefined;
  // A string goes on to the Worker, which keeps it only if it names a passage (else "unreadable" too).
  return typeof id === 'string' ? id : new Stop('unreadable');
}

/**
 * Sorts an SDK error into one reason, by its class and HTTP status only: never by its message, type
 * or request ID. A timeout is checked first, as it is a kind of connection error.
 */
export function errorReason(error: unknown): ErrorReason {
  if (error instanceof Anthropic.APIConnectionTimeoutError) return 'timeout';
  if (error instanceof Anthropic.APIConnectionError) return 'network';
  if (!(error instanceof Anthropic.APIError) || typeof error.status !== 'number') return 'other';
  const status = error.status;
  if (status === 401 || status === 403) return 'key';
  if (status === 400 || status === 404 || status === 413 || status === 422) return 'request';
  if (status === 429) return 'limit';
  if (status >= 500) return 'busy'; // 529 (overloaded) included
  return 'other';
}

export interface ClaudeOptions {
  /** Tests pass a fake fetch; the Worker uses the runtime's. */
  fetch?: typeof fetch;
}

export function createClaudeProvider(apiKey: string, options: ClaudeOptions = {}): Provider {
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 25_000, ...(options.fetch ? { fetch: options.fetch } : {}) });
  return {
    name: 'claude',
    // An API error throws a ProviderFailure holding only its reason; the page shows the
    // "can't answer now" line, and the JSON adds the reason.
    pick: async (question) => {
      let message: Anthropic.Beta.BetaMessage;
      try {
        message = await client.beta.messages.create(buildRequest(question));
      } catch (error) {
        throw new ProviderFailure(errorReason(error));
      }
      return readReply(message);
    },
  };
}
