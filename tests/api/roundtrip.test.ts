// A D1 export and import round trip (MY-CARE-PLAN 8.2, T13; phase F's G5), on the Mac only.
// run.sh makes two local D1s, each beside its own generated Wrangler config (export --local reads
// the database next to its config and has no --persist-to): `from`, with the migrations applied and
// every table seeded (roundtrip-seed.ts), exported with `wrangler d1 export --local --output`; and
// `to`, made by `wrangler d1 execute --local --file` from that export alone, with no migration
// applied first. This file compares the two: the same tables, indexes and trigger, and in every
// table the same rows, each value with its type. Each table must hold rows first, so the check
// can't pass on empty tables, and the tables are listed from the schema, so a new one can't be
// forgotten. Both databases are read-only here.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, describe, expect, it } from 'vitest';

const FOLDER = process.env.API_ROUNDTRIP;
if (!FOLDER) throw new Error('API_ROUNDTRIP is unset: run these tests with tests/api/run.sh');

/** The one D1 file Wrangler made beside a side's config. */
function open(side: 'from' | 'to'): DatabaseSync {
  const folder = join(FOLDER as string, side, '.wrangler', 'state', 'v3', 'd1', 'miniflare-D1DatabaseObject');
  const files = readdirSync(folder).filter((name) => name.endsWith('.sqlite') && name !== 'metadata.sqlite');
  if (files.length !== 1) throw new Error(`round trip: expected one D1 file in ${folder}, found ${files.length}`);
  return new DatabaseSync(join(folder, files[0] as string), { readOnly: true });
}

const from = open('from');
const to = open('to');
afterAll(() => {
  from.close();
  to.close();
});

/** Tables as the schema lists them, SQLite's own and D1's internal ones (_cf_) left out. */
const tables = (db: DatabaseSync): string[] =>
  (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name").all() as { name: string }[]).map((row) => row.name);

/** Every row of a table, each value as quote() writes it (so 1, '1' and 1.0 differ), in one fixed order. */
function contents(db: DatabaseSync, table: string): string[] {
  const columns = (db.prepare(`SELECT name FROM pragma_table_info('${table}') ORDER BY cid`).all() as { name: string }[]).map((row) => `quote("${row.name}")`);
  const select = `SELECT ${columns.join(" || ' | ' || ")} AS line FROM "${table}" ORDER BY line`;
  return (db.prepare(select).all() as { line: string }[]).map((row) => row.line);
}

describe('a local D1 export, imported into an empty D1 (8.2, T13)', () => {
  const names = tables(from);

  it('has every table of the schema in both, each with rows before the comparison', () => {
    // The migrations' 30 tables and Wrangler's own d1_migrations, all seeded.
    expect(names.length).toBe(31);
    expect(names).toContain('d1_migrations');
    expect(tables(to)).toEqual(names);
    const empty = names.filter((name) => (from.prepare(`SELECT count(*) AS n FROM "${name}"`).get() as { n: number }).n === 0);
    expect(empty).toEqual([]);
  });

  it('brings back the same rows in every table, each value with its type', () => {
    for (const name of names) expect(contents(to, name), name).toEqual(contents(from, name));
  });

  it('brings back the same indexes and the audit log\'s append-only trigger', () => {
    const schema = (db: DatabaseSync) => db.prepare("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type, name").all();
    expect(schema(to)).toEqual(schema(from));
    expect(to.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger'").all()).toEqual([{ name: 'audit_append_only' }]);
  });

  it("keeps the audit log's next id, and leaves no broken reference or damage", () => {
    expect(to.prepare('SELECT name, seq FROM sqlite_sequence ORDER BY name').all()).toEqual(from.prepare('SELECT name, seq FROM sqlite_sequence ORDER BY name').all());
    expect(to.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(to.prepare('PRAGMA integrity_check').all()).toEqual([{ integrity_check: 'ok' }]);
  });
});
