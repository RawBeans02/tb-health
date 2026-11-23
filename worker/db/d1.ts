// The part of D1's API the Worker uses, as our own types (MY-CARE-PLAN 2.4). A real D1Database
// fits them, and so can a stand-in in tests, so nothing in worker/ needs the Workers runtime's
// types. db.batch() runs its statements as one transaction, and counts as one query against
// the 50 per request (plan 2.3).
export interface Stmt {
  bind(...values: unknown[]): Stmt;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}

export interface Db {
  prepare(query: string): Stmt;
  batch(statements: Stmt[]): Promise<{ results: unknown[] }[]>;
}
