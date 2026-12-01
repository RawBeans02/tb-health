// The retention job on a running Worker with production's settings (RUNBOOK 9.1, T18; phase F's
// G6): run.sh starts the real Worker on a local D1 of its own with ENVIRONMENT=production,
// PIN_COST=library, an https SITE_ORIGIN and secrets without ALPHA_TEST_CODE (an --env-file in
// place of .dev.vars). While any period is a placeholder (decision 5), the job must delete nothing
// and say exactly why: retention_placeholders. env.ts checks that after every setting this arm
// gets right (no test code, the library's PIN cost, an https origin), so that reason also shows
// that none of those stopped it. Only the rate limit's binding and the draft consent version
// (consent_draft, decisions MC6 and MC7) come after it, and the draft is still in force.
// The seed holds rows the job would otherwise delete (seed.ts; local.test.ts shows it does).
import { DatabaseSync } from 'node:sqlite';
import { beforeAll, describe, expect, it } from 'vitest';
import { PLACEHOLDERS } from '../../../worker/retention.ts';
import { D1_FILE, retentionLines, runJob, seed, settle } from './seed.ts';

/** Every table's rows, each value as quote() writes it, in a fixed order. */
function everything(): Record<string, string[]> {
  const raw = new DatabaseSync(D1_FILE, { readOnly: true });
  try {
    const tables = (raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name").all() as { name: string }[]).map((row) => row.name);
    return Object.fromEntries(
      tables.map((table) => {
        const columns = (raw.prepare(`SELECT name FROM pragma_table_info('${table}') ORDER BY cid`).all() as { name: string }[]).map((row) => `quote("${row.name}")`);
        const lines = raw.prepare(`SELECT ${columns.join(" || ' | ' || ")} AS line FROM "${table}" ORDER BY line`).all() as { line: string }[];
        return [table, lines.map((row) => row.line)];
      }),
    );
  } finally {
    raw.close();
  }
}

/** The log's retention lines, once the run's lines are written (seed.ts settle). */
async function linesAfterRun(): Promise<ReturnType<typeof retentionLines>> {
  await settle();
  return retentionLines();
}

let before: Record<string, string[]> = {};
let lines: ReturnType<typeof retentionLines> = [];

beforeAll(async () => {
  seed();
  before = everything();
  const ran = await runJob();
  // The refusal fails the run (review TB-R16): Wrangler's test route answers 500 for a run that threw.
  expect(ran.status).toBe(500);
  lines = await linesAfterRun();
});

describe("the retention job with production's settings, while a period is a placeholder (RUNBOOK 9.1)", () => {
  it('has placeholders to refuse for: when decision 5 sets every period, this file changes with them', () => {
    expect(PLACEHOLDERS.length).toBeGreaterThan(0);
  });

  it('logs exactly one retention line, for that reason and no other', () => {
    expect(lines).toEqual([{ route: 'retention', status: 503, code: 'retention_placeholders', request_id: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
  });

  it('deletes nothing and writes no audit row: every table as it was, with rows the job would delete', () => {
    expect(before['session']!.length).toBeGreaterThan(2);
    expect(before['login_guards']!.length).toBeGreaterThan(4);
    expect(everything()).toEqual(before);
  });
});
