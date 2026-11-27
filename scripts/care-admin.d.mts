// Types for scripts/care-admin.mjs, for the Worker's own type check of its tests
// (worker/tsconfig.json takes in tests/api, which imports it).

/** The API refused: its answer is in the message, never a secret. */
export class Refused extends Error {}

/** One API call as the pages make it: JSON, the site's own Origin, the session cookie if any. */
export function client(
  site: string,
  fetcher?: typeof fetch,
): {
  call(method: string, path: string, body?: unknown): Promise<{ status: number; json: unknown }>;
  expect(status: number, what: string, method: string, path: string, body?: unknown): Promise<unknown>;
  signedIn(): boolean;
};

/** One admin task: it asks for what it needs through `ask` and prints through `say`. */
export function run(site: string, admin: string, command: string, args: string[], io: { ask: (question: string) => Promise<string>; say: (line: string) => void; fetcher?: typeof fetch }): Promise<void>;

/** What's wrong with the command line, or null. */
export function usageProblem(site: string | undefined, admin: string | undefined, command: string | undefined, args: string[]): string | null;
