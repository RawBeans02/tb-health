// D1's own count of rows read, for one request to the local Worker (MY-CARE-PLAN 8.2, 2.3; phase
// F's G4). Wrangler's local mode keeps a trace store in the run's folder,
// v3/observability/miniflare-wobs-trace-store/<one file>.sqlite, even with observability off in
// the config: one span per request (its root) and one per D1 call, with D1's response figures as
// attributes (cloudflare.d1.response.rows_read among them). Nothing here is the Worker's code: the
// store is the local runtime's, read from outside and read-only, as helpers.ts reads the D1 file.
//
// The attributes are stored as SQLite's JSONB (https://sqlite.org/jsonb.html; seen in Wrangler
// 4.151.3's store on 24 Nov 2026: 0xC7 is text with a one-byte length, 0x13 a one-digit integer),
// so SQLite's own json_extract reads them and there is no decoder here. list-reads.test.ts checks
// the figures against counts whose rows read are known.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** The run's trace store: the one .sqlite file beside metadata.sqlite. Throws if there isn't exactly one. */
export function traceStore(runFolder: string): string {
  const folder = join(runFolder, 'v3', 'observability', 'miniflare-wobs-trace-store');
  let names: string[];
  try {
    names = readdirSync(folder);
  } catch {
    throw new Error(`trace store: no folder ${folder}`);
  }
  const stores = names.filter((name) => name.endsWith('.sqlite') && name !== 'metadata.sqlite');
  if (stores.length !== 1) throw new Error(`trace store: expected one store in ${folder}, found ${stores.length}`);
  return join(folder, stores[0] as string);
}

export interface D1Call {
  /** d1_all, d1_first, d1_run or d1_batch. */
  name: string;
  /** The statement's SQL; a batch's statements, one after another. */
  query: string;
  rowsRead: number;
}

const ROWS_READ = '$."cloudflare.d1.response.rows_read"';

/**
 * The D1 calls of the one finished request to `url` (its root span's url.full), waiting up to
 * `waitMs` for its spans: the root and every span under it finished, and no new span since the
 * last look. Throws if more than one request matches, if none finishes in time, or if a D1 span
 * has no integer rows_read.
 */
export async function d1Calls(runFolder: string, url: string, waitMs = 15_000): Promise<D1Call[]> {
  const file = traceStore(runFolder);
  const deadline = Date.now() + waitMs;
  let seen = -1;
  for (;;) {
    const store = new DatabaseSync(file, { readOnly: true });
    try {
      const roots = store.prepare(`SELECT trace_id, duration_ms FROM spans WHERE parent_id IS NULL AND json_extract(attributes, '$."url.full"') = ?`).all(url) as { trace_id: string; duration_ms: number | null }[];
      if (roots.length > 1) throw new Error(`trace store: ${roots.length} requests to ${url}; expected one`);
      const root = roots[0];
      if (root && root.duration_ms !== null) {
        const spans = store
          .prepare(
            `SELECT name, duration_ms, json_type(attributes, '${ROWS_READ}') AS type, json_extract(attributes, '${ROWS_READ}') AS rows_read,
                    json_extract(attributes, '$."db.query.text"') AS query
             FROM spans WHERE trace_id = ?`,
          )
          .all(root.trace_id) as { name: string; duration_ms: number | null; type: string | null; rows_read: number | null; query: string | null }[];
        const settled = spans.every((span) => span.duration_ms !== null) && spans.length === seen;
        seen = spans.length;
        if (settled) {
          return spans
            .filter((span) => span.name.startsWith('d1_'))
            .map((span) => {
              if (span.type !== 'integer' || span.rows_read === null || span.rows_read < 0) throw new Error(`trace store: a ${span.name} span without an integer rows_read`);
              return { name: span.name, query: span.query ?? '', rowsRead: span.rows_read };
            });
        }
      }
    } finally {
      store.close();
    }
    if (Date.now() > deadline) throw new Error(`trace store: no finished request to ${url} after ${waitMs} ms`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

/** The rows D1 read for the one request to `url`: the sum over its D1 calls. Throws if it made none. */
export async function rowsRead(runFolder: string, url: string): Promise<{ total: number; calls: D1Call[] }> {
  const calls = await d1Calls(runFolder, url);
  if (calls.length === 0) throw new Error(`trace store: the request to ${url} made no D1 call`);
  return { total: calls.reduce((sum, call) => sum + call.rowsRead, 0), calls };
}
