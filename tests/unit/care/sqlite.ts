// A stand-in for D1 over Node's own SQLite, with every migration applied: the Worker's SQL runs
// as it is, against the real schema (MY-CARE-PLAN 8.2; the lead's call on data-A4). D1 is
// SQLite; db.batch() is one transaction in both. Shared by the care unit tests.
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { Db, Stmt } from '../../../worker/db/d1.ts';

// Every migration in migrations/, in order: a new one is in every test without a change here.
const MIGRATIONS = readdirSync(new URL('../../../migrations/', import.meta.url)).filter((name) => /^\d{4}_.*\.sql$/.test(name)).sort();

interface Query extends Stmt {
  readonly sql: string;
  readonly params: unknown[];
}

/** A fresh database with every migration, behind D1's API as worker/db/d1.ts types it. */
export function sqlite(): { db: Db; raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  for (const file of MIGRATIONS) raw.exec(readFileSync(new URL(`../../../migrations/${file}`, import.meta.url), 'utf8'));
  const values = (params: unknown[]) => params as (string | number | null)[];
  const query = (sql: string, params: unknown[] = []): Query => ({
    sql,
    params,
    bind: (...next: unknown[]) => query(sql, next),
    first: async <T>() => (raw.prepare(sql).get(...values(params)) ?? null) as T | null,
    all: async <T>() => ({ results: raw.prepare(sql).all(...values(params)) as T[] }),
    run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...values(params)).changes) } }),
  });
  const db: Db = {
    prepare: (sql) => query(sql),
    batch: async (statements) => {
      raw.exec('BEGIN');
      try {
        const results = (statements as Query[]).map((statement) => ({ results: raw.prepare(statement.sql).all(...values(statement.params)) as unknown[] }));
        raw.exec('COMMIT');
        return results;
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return { db, raw };
}
