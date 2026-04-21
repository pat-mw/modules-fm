import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { serverEnv } from '@modules-fm/env/server';
import * as schema from './schema';

/**
 * Module-level singleton. `postgres-js` pools connections internally; we
 * never close it explicitly because it lives for the lifetime of the
 * process (Next serverless instances recycle it via hot-reload cache in
 * dev and per-instance reuse in prod).
 */
const client = postgres(serverEnv.DATABASE_URL, {
  // Supabase's local Postgres handles prepares fine, but disabling them
  // is the recommended setting when fronting a pgbouncer in transaction
  // mode (Supabase pooler uses txn mode in prod). Harmless locally.
  prepare: false,
});

export const db = drizzle(client, { schema });
export type DB = typeof db;

// Re-export schema so `db.query.<table>` has types attached.
export { schema };
