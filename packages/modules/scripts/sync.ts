#!/usr/bin/env tsx
/**
 * `pnpm modules:sync` — reconcile the `modules` catalog table with what's
 * in code, and regenerate `mount-paths.ts`.
 *
 * Run this after:
 *   - adding a new module to `MODULE_REGISTRY`,
 *   - bumping a module's `manifest.version`,
 *   - editing a block's Zod schema (so `block_schemas` JSONB snapshot
 *     reflects the new shape),
 *   - editing a module's `settingsSchema`,
 *   - adding/removing a `capabilities.routes.mountPath`.
 *
 * Idempotent: running twice is a no-op. The upsert keys on `modules.slug`
 * (unique).
 *
 * Why JSON-Schema snapshots: the frontend page-builder, and potentially
 * cross-language tooling, can't consume a live Zod instance. Snapshotting
 * to JSON Schema at sync time gives every consumer a stable, portable
 * shape without them having to depend on the module package itself.
 * `zod-to-json-schema` is the standard pairing.
 *
 * Env: reads `DATABASE_URL` and `SUPABASE_SECRET_KEY` through
 * `@modules-fm/env/server` (same validator every other consumer uses — no
 * direct `process.env` reads, per repo convention).
 */

import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import { sql } from 'drizzle-orm';
import { zodToJsonSchema } from 'zod-to-json-schema';

import { db } from '@modules-fm/db';
import { modules } from '@modules-fm/db/schema/core';

import { MODULE_REGISTRY } from '../src/registry';
import { buildMountPathsFile } from './mount-paths-codegen';
import { buildVercelJsonFile } from './vercel-json-codegen';
import { writeModuleRouteFiles } from './module-routes-codegen';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MOUNT_PATHS_FILE = resolve(__dirname, '../src/mount-paths.ts');
const VERCEL_JSON_FILE = resolve(__dirname, '../../../apps/web/vercel.json');

/**
 * Regenerate `src/mount-paths.ts` from module manifests. File body is
 * computed by `buildMountPathsFile` (shared with the CI drift check so
 * both stay in lockstep); this wrapper just writes it to disk.
 */
async function regenerateMountPaths(): Promise<readonly string[]> {
  const { body, paths } = buildMountPathsFile();
  await writeFile(MOUNT_PATHS_FILE, body, 'utf8');
  return paths;
}

/**
 * Regenerate `apps/web/vercel.json` from every module's
 * `capabilities.server.cron` declarations. File body is computed by
 * `buildVercelJsonFile` (shared with the CI drift check); this wrapper
 * just writes it to disk. When no module declares cron (MVP today),
 * the crons array is empty and the file still regenerates cleanly.
 */
async function regenerateVercelJson(): Promise<number> {
  const { body, crons } = buildVercelJsonFile();
  await writeFile(VERCEL_JSON_FILE, body, 'utf8');
  return crons.length;
}

/**
 * Regenerate the module-route shim tree under
 * `apps/web/app/s/[host]/(modules)/`. Walks each manifest's
 * `capabilities.routes` and emits a `layout.tsx` (with the
 * tenant-resolution + enabled-modules guard) plus a `page.tsx` per
 * declared route. Orphan files (no matching manifest entry) are
 * deleted; hand-written files trigger an explicit error so they
 * can be migrated rather than silently overwritten.
 */
async function regenerateModuleRoutes(): Promise<{
  written: number;
  removed: number;
}> {
  return writeModuleRouteFiles();
}

/**
 * Upsert one `modules` catalog row per entry in `MODULE_REGISTRY`. The
 * `block_schemas` JSONB is a `{ [blockSlug]: JSONSchema }` map — one
 * snapshot per block — so the builder can pull the schema for any block
 * type without loading the module's TS at runtime.
 *
 * `settingsSchema` is snapshotted the same way when present; block-only
 * modules (like hero) omit it and we write `null`.
 */
async function syncCatalogRows() {
  for (const [slug, mod] of Object.entries(MODULE_REGISTRY)) {
    const blockSchemas = Object.fromEntries(
      Object.entries(mod.blocks).map(([blockSlug, block]) => [
        blockSlug,
        zodToJsonSchema(block.schema, blockSlug),
      ]),
    );
    const settingsSchema = mod.settingsSchema
      ? zodToJsonSchema(mod.settingsSchema, `${slug}-settings`)
      : null;

    // Postgres upsert via `onConflictDoUpdate`. The conflict target is
    // the unique constraint on `modules.slug` (constraint name:
    // `modules_slug_key`). `updatedAt` is bumped on every conflict so
    // downstream caches (the tenant resolver, any future module-index
    // view) can detect changes cheaply.
    await db
      .insert(modules)
      .values({
        slug: mod.manifest.slug,
        name: mod.manifest.name,
        description: mod.manifest.description ?? null,
        category: mod.manifest.category,
        iconUrl: mod.manifest.iconUrl ?? null,
        version: mod.manifest.version,
        capabilities: mod.manifest.capabilities,
        blockSchemas,
        settingsSchema,
      })
      .onConflictDoUpdate({
        target: modules.slug,
        set: {
          name: mod.manifest.name,
          description: mod.manifest.description ?? null,
          category: mod.manifest.category,
          iconUrl: mod.manifest.iconUrl ?? null,
          version: mod.manifest.version,
          capabilities: mod.manifest.capabilities,
          blockSchemas,
          settingsSchema,
          updatedAt: sql`now()`,
        },
      });

    console.log(
      `  ✓ ${slug}@v${mod.manifest.version} (${Object.keys(blockSchemas).length} block${
        Object.keys(blockSchemas).length === 1 ? '' : 's'
      })`,
    );
  }
}

async function main() {
  console.log('› regenerating mount-paths.ts');
  const paths = await regenerateMountPaths();
  console.log(
    `  ✓ ${paths.length} reserved path${paths.length === 1 ? '' : 's'}`,
  );

  console.log('› regenerating apps/web/vercel.json');
  const cronCount = await regenerateVercelJson();
  console.log(`  ✓ ${cronCount} cron job${cronCount === 1 ? '' : 's'}`);

  console.log('› regenerating apps/web/app/s/[host]/(modules)/');
  const { written, removed } = await regenerateModuleRoutes();
  console.log(
    `  ✓ ${written} file${written === 1 ? '' : 's'} written` +
      (removed > 0 ? `, ${removed} orphan${removed === 1 ? '' : 's'} removed` : ''),
  );

  console.log(`› upserting ${Object.keys(MODULE_REGISTRY).length} modules`);
  await syncCatalogRows();

  console.log('✓ modules synced');
  // drizzle-orm / postgres-js leaves a persistent connection pool open
  // (see client.ts comment); exit explicitly so the script terminates.
  process.exit(0);
}

main().catch((err) => {
  console.error('✗ modules:sync failed');
  console.error(err);
  process.exit(1);
});
