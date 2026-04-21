#!/usr/bin/env tsx
/**
 * `pnpm db:seed` — populate local Postgres with a minimum-viable demo
 * tenant so `http://demo.localhost:3000` renders the hero block end-to-end.
 *
 * This is the **update_13** forcing seed — deliberately narrow, idempotent,
 * and direct-DB (bypasses Supabase Auth). The scratchpad calls out that
 * the `handle_new_user` trigger is wired but not yet exercised by a real
 * signup; this seed writes into `profiles` directly and leaves the trigger
 * exercise for a later update (signup happy-path from the UI, or update_16
 * if the full seed grows to use the Admin API).
 *
 * What it creates:
 *   - a demo profile row (fixed UUID for repeatable runs)
 *   - a tenant with slug `demo`, owned by that profile
 *   - a `tenant_members` row making the profile an owner
 *   - enables the `hero` module for the tenant (no settings)
 *   - a published home page (slug `home`)
 *   - one hero `page_block` with the block's default config
 *
 * Idempotent via `ON CONFLICT DO NOTHING` / `DO UPDATE` — run twice,
 * state is identical. Relies on `pnpm modules:sync` having already
 * populated the `modules` catalog row for `hero` (that's the FK target
 * for both `tenant_modules.module_slug` and `page_blocks.module_slug`).
 *
 * Env: reads `DATABASE_URL` via the shared db client — no direct
 * `process.env` reads, per repo convention.
 */

import { sql } from 'drizzle-orm';

import { db } from './client';
import {
  modules,
  pageBlocks,
  pages,
  profiles,
  tenantMembers,
  tenantModules,
  tenants,
} from './schema/core';

// Fixed UUIDs so the seed is idempotent and referenceable. In dev we
// never have real auth.users rows for these; a follow-up may replace
// them with Supabase Admin-API-created users and let the
// `handle_new_user` trigger populate profiles.
const DEMO_PROFILE_ID = '00000000-0000-0000-0000-000000000001';
const DEMO_TENANT_ID = '00000000-0000-0000-0000-0000000000a1';
const DEMO_PAGE_ID = '00000000-0000-0000-0000-0000000000b1';

async function main() {
  console.log('› checking hero catalog row');
  const [hero] = await db
    .select()
    .from(modules)
    .where(sql`${modules.slug} = 'hero'`);
  if (!hero) {
    throw new Error(
      'modules.hero catalog row missing — run `pnpm modules:sync` first',
    );
  }

  console.log('› upserting demo profile');
  await db
    .insert(profiles)
    .values({
      id: DEMO_PROFILE_ID,
      email: 'demo@modules.fm',
      displayName: 'Demo Artist',
      isPlatformAdmin: false,
    })
    .onConflictDoUpdate({
      target: profiles.id,
      set: { email: 'demo@modules.fm', displayName: 'Demo Artist' },
    });

  console.log('› upserting demo tenant');
  await db
    .insert(tenants)
    .values({
      id: DEMO_TENANT_ID,
      slug: 'demo',
      name: 'Demo Artist',
      status: 'active',
      ownerId: DEMO_PROFILE_ID,
      theme: {},
    })
    .onConflictDoUpdate({
      target: tenants.id,
      set: { slug: 'demo', name: 'Demo Artist', status: 'active' },
    });

  console.log('› upserting tenant owner membership');
  await db
    .insert(tenantMembers)
    .values({
      tenantId: DEMO_TENANT_ID,
      userId: DEMO_PROFILE_ID,
      role: 'owner',
    })
    .onConflictDoNothing();

  console.log('› enabling hero module for demo tenant');
  await db
    .insert(tenantModules)
    .values({
      tenantId: DEMO_TENANT_ID,
      moduleSlug: 'hero',
      settings: {},
    })
    .onConflictDoNothing();

  console.log('› upserting home page');
  await db
    .insert(pages)
    .values({
      id: DEMO_PAGE_ID,
      tenantId: DEMO_TENANT_ID,
      slug: 'home',
      title: 'Home',
      status: 'published',
      publishedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: pages.id,
      set: { status: 'published', publishedAt: new Date() },
    });

  console.log('› replacing hero block on home page');
  // Blocks are positional; simplest idempotent path is "blow away and
  // re-insert" within this one page. Safe because nothing else edits
  // demo tenant's home page.
  await db.delete(pageBlocks).where(sql`${pageBlocks.pageId} = ${DEMO_PAGE_ID}`);
  await db.insert(pageBlocks).values({
    pageId: DEMO_PAGE_ID,
    moduleSlug: 'hero',
    blockSlug: 'hero',
    moduleVersion: hero.version,
    position: 0,
    config: {
      headline: 'Hello from the demo artist',
      subtitle: 'The hero module rendered end-to-end.',
      align: 'center',
    },
  });

  console.log('✓ seeded — http://demo.localhost:3000 should render');
  process.exit(0);
}

main().catch((err) => {
  console.error('✗ db:seed failed');
  console.error(err);
  process.exit(1);
});
