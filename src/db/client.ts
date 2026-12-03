import "server-only";
import { openDb, type DB } from "./open";

export type { DB };

const globalForDb = globalThis as unknown as { vfcDb?: DB };

/** Lazily opened singleton (survives hot reload in dev). */
export function getDb(): DB {
  if (!globalForDb.vfcDb) globalForDb.vfcDb = openDb();
  return globalForDb.vfcDb;
}
