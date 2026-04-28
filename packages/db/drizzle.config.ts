// drizzle-kit reads this config for `generate`, `migrate`, `push`, `studio`.
//
// We deliberately read `process.env.DATABASE_URL` directly here rather than
// going through `@modules-fm/env/server`. Two reasons:
//   1. drizzle-kit compiles this file to CJS and hoists ESM imports; mixing
//      a `dotenv.config()` call with a `serverEnv` import fails because the
//      env validator runs before dotenv loads (imports are hoisted).
//   2. drizzle-kit only needs DATABASE_URL; paying the full server-env
//      validation cost at generate/migrate time surfaces unrelated errors
//      (e.g. missing SUPABASE_SECRET_KEY) when the only thing that matters
//      is DB connectivity.
//
// Env loading precedence:
//   1. already-set process.env (e.g. from turbo or a CI shell)
//   2. repo-root `.env.local` via dotenv (dev)
import { config } from 'dotenv';
import { resolve } from 'node:path';
import { defineConfig } from 'drizzle-kit';

config({ path: resolve(process.cwd(), '../../.env.local') });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    'DATABASE_URL is not set. Check .env.local at the repo root, or export it in your shell.',
  );
}

export default defineConfig({
  dialect: 'postgresql',
  // Multi-path: core tables + every module-owned table barrel.
  // drizzle-kit reads files directly via filesystem paths so this
  // sidesteps the `db → modules` package dep that a runtime
  // `import` would require (and which would close a cycle with
  // `modules → db`). The runtime Drizzle client (in src/client.ts)
  // continues to import `./schema/index.ts` which re-exports core
  // only — module code imports each module's schema directly from
  // its own `schema.ts` instead of relying on the typed
  // `db.query.<table>` surface.
  schema: ['./src/schema/index.ts', '../modules/src/schemas.ts'],
  out: './drizzle',
  dbCredentials: { url: databaseUrl },
  casing: 'snake_case',
  verbose: true,
  strict: true,
});
