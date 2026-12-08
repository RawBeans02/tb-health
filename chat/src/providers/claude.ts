// Claude picks the passage (decision V42, quote mode; decision 1: Claude is the provider).
// Called only from the deployed Worker, through the official TypeScript SDK, with the key from the
// Worker's ANTHROPIC_API_KEY secret. The model ID, request shape and structured-output format come
// from the claude-api skill (Claude Opus 5.5; JSON outputs through output_config.format).
import Anthropic from '@anthropic-ai/sdk';
import { INSTRUCTIONS } from '../instructions.ts';
import { answerIds, passages } from '../passages.ts';
import type { Provider } from './types.ts';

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

/** The reply's passage ID, or "none" for a refusal, a cut-off reply or anything unreadable. */
export function readReply(message: Anthropic.Beta.BetaMessage): unknown {
  if (message.stop_reason !== 'end_turn') return 'none';
  const text = message.content.map((block) => (block.type === 'text' ? block.text : '')).join('');
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null ? (parsed as { passage_id?: unknown }).passage_id : 'none';
  } catch {
    return 'none';
  }
}

export interface ClaudeOptions {
  /** Tests pass a fake fetch; the Worker uses the runtime's. */
  fetch?: typeof fetch;
}

export function createClaudeProvider(apiKey: string, options: ClaudeOptions = {}): Provider {
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 25_000, ...(options.fetch ? { fetch: options.fetch } : {}) });
  return {
    name: 'claude',
    // An API error throws, and the Worker shows the "can't answer now" line with no detail.
    pick: async (question) => readReply(await client.beta.messages.create(buildRequest(question))),
  };
}
