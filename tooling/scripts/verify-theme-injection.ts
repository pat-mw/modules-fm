/**
 * One-shot verification script for update_02 runtime test.
 *
 * Writes a distinctive theme override to the `demo` tenant, lets
 * the tenant layout pick it up, and prints curl guidance. Safe
 * to run multiple times — idempotent.
 *
 *   pnpm tsx --env-file-if-exists=.env.local tooling/scripts/verify-theme-injection.ts <mode>
 *
 *   mode: "set"    — write orange-red primary + 1rem radius (default)
 *         "reset"  — clear all overrides
 */

import { eq } from 'drizzle-orm';

import { db } from '../../packages/db/src/client';
import { tenants } from '../../packages/db/src/schema/core';

async function main() {
  const mode = (process.argv[2] ?? 'set') as 'set' | 'reset';

  const [row] = await db
    .select({ id: tenants.id, slug: tenants.slug, theme: tenants.theme })
    .from(tenants)
    .where(eq(tenants.slug, 'demo'))
    .limit(1);

  if (!row) {
    console.error('❌ No `demo` tenant — run `pnpm db:seed` first.');
    process.exit(1);
  }

  console.log('Current theme:', JSON.stringify(row.theme, null, 2));

  const next = mode === 'reset'
    ? {}
    : {
        vars: {
          light: {
            primary: 'oklch(0.6 0.25 30)',
            radius: '1rem',
          },
          dark: {
            primary: 'oklch(0.3 0.15 30)',
          },
        },
      };

  await db.update(tenants).set({ theme: next }).where(eq(tenants.id, row.id));
  console.log(`✓ Set demo.theme to:`, JSON.stringify(next, null, 2));
  console.log('');
  console.log('Run: curl -s http://demo.localhost:3000/ | grep -o "<style>[^<]*</style>"');
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
