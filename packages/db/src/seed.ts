#!/usr/bin/env tsx
/**
 * `pnpm db:seed` — populate local Postgres with a minimum-viable demo
 * tenant so `http://demo.localhost:3000` renders the hero block AND
 * logging in as `TEST_USER_EMAIL` at `/login` drops into a populated
 * `/dashboard` (not the empty "no tenants" shell).
 *
 * This is the **update_15** forcing seed. Unlike update_13, which wrote
 * `profiles` directly and left the `handle_new_user` trigger unexercised
 * from the seed path, this version drives the Supabase Admin API to
 * create a real `auth.users` row — which fires the trigger, populating
 * `profiles` before the seed's own `onConflictDoUpdate` runs. The
 * dev test user is then attached as an `owner` of the demo tenant.
 *
 * What it creates / maintains:
 *   - `auth.users` row for `TEST_USER_EMAIL` (find-or-create, Admin API)
 *   - `public.profiles` row populated by the `handle_new_user` trigger
 *     (seed upserts `display_name` on top, idempotent)
 *   - a tenant with slug `demo`, owned by the test user
 *   - a `tenant_members` row making the test user an owner
 *   - enables the `hero` module for the tenant (no settings)
 *   - a published home page (slug `home`)
 *   - one hero `page_block` with a fixed config
 *
 * Idempotency: find-or-create for the auth user (by email), upserts
 * everywhere else. Re-run after a `supabase db reset` or a repeat
 * `pnpm db:seed` produces identical state.
 *
 * Env (all via `@modules-fm/env/server`):
 *   - `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY` — Admin API
 *   - `TEST_USER_EMAIL`, `TEST_USER_PASSWORD` — optional; if unset the
 *     seed skips auth-user creation and falls back to the legacy
 *     fixed-UUID demo profile (keeps CI / no-env-file runs working).
 *
 * Relies on `pnpm modules:sync` having already populated the `modules`
 * catalog row for `hero` (FK target for both `tenant_modules.module_slug`
 * and `page_blocks.module_slug`).
 */

import { serverEnv } from '@modules-fm/env/server';
import { createClient } from '@supabase/supabase-js';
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

// Fixed IDs for everything except the owning user — the user UUID is
// resolved at runtime from `auth.users` via the Admin API (or falls
// back to the legacy DEMO_PROFILE_ID when no TEST_USER_EMAIL is set).
const DEMO_TENANT_ID = '00000000-0000-0000-0000-0000000000a1';
const DEMO_PAGE_ID = '00000000-0000-0000-0000-0000000000b1';
const LEGACY_DEMO_PROFILE_ID = '00000000-0000-0000-0000-000000000001';

async function resolveOwnerUserId(): Promise<string> {
  const email = serverEnv.TEST_USER_EMAIL;
  const password = serverEnv.TEST_USER_PASSWORD;

  if (!email || !password) {
    console.log(
      '› TEST_USER_EMAIL / TEST_USER_PASSWORD not set — falling back to legacy demo profile',
    );
    // Ensure the legacy profile row exists so the demo tenant FK lands.
    await db
      .insert(profiles)
      .values({
        id: LEGACY_DEMO_PROFILE_ID,
        email: 'demo@modules.fm',
        displayName: 'Demo Artist',
        isPlatformAdmin: true,
      })
      .onConflictDoUpdate({
        target: profiles.id,
        set: {
          email: 'demo@modules.fm',
          displayName: 'Demo Artist',
          isPlatformAdmin: true,
        },
      });
    return LEGACY_DEMO_PROFILE_ID;
  }

  console.log(`› resolving auth user for ${email}`);
  const admin = createClient(
    serverEnv.NEXT_PUBLIC_SUPABASE_URL,
    serverEnv.SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  // Find-or-create keyed on email. `listUsers` paginates (default 50/page) —
  // fine for dev-seed volumes. If the local `auth.users` ever exceeds 50
  // users, pagination + per-page filtering becomes the cheap fix; for now
  // the first page is enough.
  const { data: list, error: listErr } = await admin.auth.admin.listUsers();
  if (listErr) throw listErr;

  const existing = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (existing) {
    console.log(`  ✓ found existing auth user (${existing.id})`);
    return existing.id;
  }

  console.log('  › creating auth user via Admin API');
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // skip the confirmation round-trip — local dev
    user_metadata: { display_name: email.split('@')[0] ?? 'dev user' },
  });
  if (createErr) throw createErr;
  if (!created.user) throw new Error('Admin API returned no user');
  console.log(`  ✓ created auth user (${created.user.id}) — handle_new_user trigger fired`);
  return created.user.id;
}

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

  const ownerUserId = await resolveOwnerUserId();

  console.log('› upserting profile display_name + granting isPlatformAdmin to dev user');
  const displayName =
    ownerUserId === LEGACY_DEMO_PROFILE_ID ? 'Demo Artist' : 'Pat (dev)';
  // Local-dev convention: the seeded user is always a platform admin so
  // `/admin/*` is reachable out of the box. Production installs grant
  // admin manually via SQL.
  await db
    .insert(profiles)
    .values({
      id: ownerUserId,
      email: serverEnv.TEST_USER_EMAIL ?? 'demo@modules.fm',
      displayName,
      isPlatformAdmin: true,
    })
    .onConflictDoUpdate({
      target: profiles.id,
      set: { displayName, isPlatformAdmin: true },
    });

  console.log('› upserting demo tenant');
  await db
    .insert(tenants)
    .values({
      id: DEMO_TENANT_ID,
      slug: 'demo',
      name: 'Demo Artist',
      status: 'active',
      ownerId: ownerUserId,
      theme: {},
    })
    .onConflictDoUpdate({
      target: tenants.id,
      set: {
        slug: 'demo',
        name: 'Demo Artist',
        status: 'active',
        ownerId: ownerUserId,
      },
    });

  console.log('› upserting tenant owner membership');
  await db
    .insert(tenantMembers)
    .values({
      tenantId: DEMO_TENANT_ID,
      userId: ownerUserId,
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

  // Shows module: enable + insert demo gigs so the artist lands in
  // a populated dashboard. Soft-fails when the catalog row is
  // missing — the precondition `pnpm modules:sync` is the same as
  // for hero, but this branch keeps `db:seed` working on a partial
  // bootstrap rather than throwing.
  console.log('› checking shows catalog row');
  const [showsCatalog] = await db
    .select()
    .from(modules)
    .where(sql`${modules.slug} = 'shows'`);
  if (!showsCatalog) {
    console.warn(
      '  ⚠ shows catalog row missing — skipping shows seed. Run `pnpm modules:sync` to enable.',
    );
  } else {
    console.log('› enabling shows module for demo tenant');
    await db
      .insert(tenantModules)
      .values({
        tenantId: DEMO_TENANT_ID,
        moduleSlug: 'shows',
        settings: { timezone: 'UTC', showPastShows: false },
      })
      .onConflictDoNothing();

    console.log('› seeding demo shows');
    // Relative import — `@modules-fm/modules` isn't a dep of
    // `@modules-fm/db` (would close a build cycle: modules already
    // depends on db). tsx resolves the file directly so the seed
    // script reaches the shows schema without forcing a package
    // edge.
    const { shows: showsTable } = await import('../../modules/src/shows/schema');
    const now = new Date();
    const past = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const soon = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    const later = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);

    const demoShows = [
      {
        slug: 'opening-night-recap',
        title: 'Opening Night',
        startsAt: past,
        venue: 'The Old Town Hall',
        city: 'Bristol',
        country: 'UK',
        description:
          'A retrospective on the opening night — sold out, full-band set.',
        ticketUrl: null,
        position: 1,
      },
      {
        slug: 'spring-tour-london',
        title: 'Spring Tour: London',
        startsAt: soon,
        venue: 'EartH Hackney',
        city: 'London',
        country: 'UK',
        description: 'First show of the spring tour — full band, new material.',
        ticketUrl: 'https://example.com/tickets/london',
        position: 2,
      },
      {
        slug: 'spring-tour-manchester',
        title: 'Spring Tour: Manchester',
        startsAt: later,
        venue: 'Albert Hall',
        city: 'Manchester',
        country: 'UK',
        description: 'Second leg of the tour — Albert Hall closing show.',
        ticketUrl: 'https://example.com/tickets/manchester',
        position: 3,
      },
    ];

    for (const show of demoShows) {
      await db
        .insert(showsTable)
        .values({ tenantId: DEMO_TENANT_ID, ...show })
        .onConflictDoUpdate({
          target: [showsTable.tenantId, showsTable.slug],
          set: {
            title: show.title,
            startsAt: show.startsAt,
            venue: show.venue,
            city: show.city,
            country: show.country,
            description: show.description,
            ticketUrl: show.ticketUrl,
            position: show.position,
            updatedAt: sql`now()`,
          },
        });
    }
    console.log(`  ✓ ${demoShows.length} demo shows`);
  }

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

  console.log('✓ seeded — http://demo.localhost:3000 should render,');
  console.log(`  and logging in as ${serverEnv.TEST_USER_EMAIL ?? '(no test user)'} at /login should populate /dashboard`);
  process.exit(0);
}

main().catch((err) => {
  console.error('✗ db:seed failed');
  console.error(err);
  process.exit(1);
});
