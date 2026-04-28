#!/usr/bin/env tsx
/**
 * `pnpm modules:codegen` — DB-free code generation step.
 *
 * Runs every codegen target driven by manifests in the registry:
 *   - `packages/modules/src/mount-paths.ts`
 *   - `apps/web/vercel.json` (cron entries; empty today)
 *   - `apps/web/app/s/[host]/(modules)/<mountPath>/...` shim tree
 *
 * Separated from `sync.ts` (which also touches the DB) so that
 * Turbo can wire `dev` / `build` / `typecheck` to depend on this
 * without requiring a Supabase connection. Fresh clones, CI, and
 * Vercel builds all run codegen as a build dependency; only
 * developers re-syncing the catalog need the DB-touching path.
 *
 * Idempotent: running twice produces no on-disk diff.
 */

import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import { buildMountPathsFile } from './mount-paths-codegen';
import { buildVercelJsonFile } from './vercel-json-codegen';
import { writeModuleRouteFiles } from './module-routes-codegen';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MOUNT_PATHS_FILE = resolve(__dirname, '../src/mount-paths.ts');
const VERCEL_JSON_FILE = resolve(__dirname, '../../../apps/web/vercel.json');

async function main() {
  console.log('› regenerating mount-paths.ts');
  const { body: mpBody, paths } = buildMountPathsFile();
  await writeFile(MOUNT_PATHS_FILE, mpBody, 'utf8');
  console.log(`  ✓ ${paths.length} reserved path${paths.length === 1 ? '' : 's'}`);

  console.log('› regenerating apps/web/vercel.json');
  const { body: vjBody, crons } = buildVercelJsonFile();
  await writeFile(VERCEL_JSON_FILE, vjBody, 'utf8');
  console.log(`  ✓ ${crons.length} cron job${crons.length === 1 ? '' : 's'}`);

  console.log('› regenerating apps/web/app/s/[host]/(modules)/');
  const { written, removed } = await writeModuleRouteFiles();
  console.log(
    `  ✓ ${written} file${written === 1 ? '' : 's'} written` +
      (removed > 0 ? `, ${removed} orphan${removed === 1 ? '' : 's'} removed` : ''),
  );

  console.log('✓ modules:codegen complete');
  process.exit(0);
}

main().catch((err) => {
  console.error('✗ modules:codegen failed');
  console.error(err);
  process.exit(1);
});
