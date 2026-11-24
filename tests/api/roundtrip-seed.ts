// The seed for the D1 round trip (MY-CARE-PLAN 8.2; phase F's G5), printed as SQL for
// `wrangler d1 execute --file`: every table, as tests/unit/care/seed-all.ts seeds it for a health
// worker, an admin and two patients, plus values an export could get wrong: quotes, a backslash, a
// semicolon and "--" inside text, a new line and a tab, Filipino and an emoji, the longest note the
// schema allows, an empty string beside a NULL, and times past 2^31. run.sh runs it with Node's
// own TypeScript support. Made-up data only.
//   node tests/api/roundtrip-seed.ts > seed.sql
import type { DatabaseSync } from 'node:sqlite';
import { person, seedPatient, seedWorker } from '../unit/care/seed-all.ts';

const NOW = 1_800_000_000_000;

/** A SQL literal: text quoted with its quotes doubled, a whole number as it is, or NULL. */
function literal(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  if (typeof value === 'string') return `'${value.replaceAll("'", "''")}'`;
  throw new Error(`roundtrip-seed: no literal for ${typeof value} ${String(value)}`);
}

const statements: string[] = [];
/** Stands in for node:sqlite's handle as seed-all.ts uses it: prepare(sql).run(...values), with ? places. */
const recorder = {
  prepare: (sql: string) => ({
    run: (...values: unknown[]) => {
      let i = 0;
      const filled = sql.replace(/\?/g, () => literal(values[i++]));
      if (i !== values.length) throw new Error(`roundtrip-seed: ${values.length} values for ${i} places in ${sql}`);
      statements.push(`${filled};`);
    },
  }),
} as unknown as DatabaseSync;

const worker = person('rtw', 3);
const admin = person('rta', 4);
seedWorker(recorder, worker, admin, NOW);
seedPatient(recorder, person('rtp1', 5), worker, NOW);
seedPatient(recorder, person('rtp2', 6), worker, NOW + 1);

// Text an export has to escape, and the edges of the types.
const awkward = "Sample record fixture: it's a \"quoted\" note; -- not a comment\nsecond line\twith a tab, a backslash \\ and Filipino: Mabuhay, Señor Niño 🙂";
statements.push(
  `INSERT INTO consultations (id, patient_id, seen_on, place, seen_by, notes, next_visit_on, author_id, author_role, created_at) VALUES (${[
    'rtp1-consultation-awkward',
    'rtp1-user',
    '2026-11-03',
    "Sample clinic's annex",
    null,
    awkward,
    '2026-12-03',
    'rtp1-user',
    'patient',
    NOW + 2,
  ]
    .map(literal)
    .join(', ')});`,
  `INSERT INTO consultations (id, patient_id, seen_on, notes, author_role, created_at, retracted_at, retracted_by) VALUES (${['rtp2-consultation-longest', 'rtp2-user', '2026-11-04', `Sample record fixture ${'x'.repeat(1978)}`, 'patient', NOW + 3, NOW + 4, 'rtp2-user'].map(literal).join(', ')});`,
  // An empty note beside the NULL ones: the export must keep the two apart.
  `UPDATE workers SET verification_note = '' WHERE user_id = 'rtw-user';`,
);
process.stdout.write(`${statements.join('\n')}\n`);
