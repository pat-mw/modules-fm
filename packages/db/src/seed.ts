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

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { serverEnv } from '@modules-fm/env/server';
import { createClient } from '@supabase/supabase-js';
import { eq, sql } from 'drizzle-orm';

import { db } from './client';
import {
  assets,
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

// ── stream module seed ─────────────────────────────────────────

const STREAM_AUDIO_BUCKET = 'tenant-audio';
const TENANT_ASSETS_BUCKET = 'tenant-assets'; // public images
const STREAM_AUDIO_CACHE = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '.seed-cache',
  'stream-audio',
);
const STREAM_COVER_CACHE = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '.seed-cache',
  'stream-covers',
);

const DEMO_ALBUM_IDS = {
  midnight: '00000000-0000-0000-0000-0000000000c1',
  paper: '00000000-0000-0000-0000-0000000000c2',
  first: '00000000-0000-0000-0000-0000000000c3',
} as const;

type DemoTrack = {
  slug: string;
  title: string;
  position: number | null;
  durationSec: number;
  /** SoundHelix demo URL — public domain, free for any use. */
  source: string;
};

type DemoAlbum = {
  id: string;
  slug: string;
  title: string;
  releaseDate: string;
  genre: string;
  description: string;
  accent: string;
  externalLinks: Record<string, string>;
  position: number;
  /** Picsum seed for the cover image — deterministic per album. */
  coverSeed: string;
  tracks: DemoTrack[];
};

const SOUNDHELIX = (n: number) =>
  `https://www.soundhelix.com/examples/mp3/SoundHelix-Song-${n}.mp3`;

const DEMO_ALBUMS: DemoAlbum[] = [
  {
    id: DEMO_ALBUM_IDS.midnight,
    slug: 'midnight-static',
    title: 'Midnight Static',
    releaseDate: '2025-09-12',
    genre: 'electronic',
    description:
      'Recorded over three weeks in Berlin. A loose collection of late-night sketches built around modular patches and field recordings.',
    accent: '#22d3a3',
    externalLinks: {
      spotify: 'https://open.spotify.com/album/example-midnight-static',
      bandcamp: 'https://example.bandcamp.com/album/midnight-static',
    },
    position: 1,
    coverSeed: 'midnight-static',
    tracks: [
      { slug: 'pulse',     title: 'Pulse',     position: 1, durationSec: 372, source: SOUNDHELIX(1) },
      { slug: 'static',    title: 'Static',    position: 2, durationSec: 425, source: SOUNDHELIX(2) },
      { slug: 'low-tide',  title: 'Low Tide',  position: 3, durationSec: 298, source: SOUNDHELIX(3) },
    ],
  },
  {
    id: DEMO_ALBUM_IDS.paper,
    slug: 'paper-lanterns',
    title: 'Paper Lanterns',
    releaseDate: '2024-04-22',
    genre: 'indie folk',
    description:
      "Acoustic. Mostly. The B-sides got noisy in places and we kept those takes.",
    accent: '#f59e0b',
    externalLinks: {
      spotify: 'https://open.spotify.com/album/example-paper-lanterns',
    },
    position: 2,
    coverSeed: 'paper-lanterns',
    tracks: [
      { slug: 'porch-light',    title: 'Porch Light',    position: 1, durationSec: 218, source: SOUNDHELIX(6) },
      { slug: 'paper-lanterns', title: 'Paper Lanterns', position: 2, durationSec: 264, source: SOUNDHELIX(7) },
    ],
  },
  {
    id: DEMO_ALBUM_IDS.first,
    slug: 'first-light',
    title: 'First Light',
    releaseDate: '2022-11-04',
    genre: 'ambient',
    description:
      'The debut. Long-form pieces designed to be played on repeat in a quiet room.',
    accent: '#a78bfa',
    externalLinks: {
      bandcamp: 'https://example.bandcamp.com/album/first-light',
    },
    position: 3,
    coverSeed: 'first-light',
    tracks: [
      { slug: 'before-dawn', title: 'Before Dawn', position: 1, durationSec: 624, source: SOUNDHELIX(10) },
    ],
  },
];

/**
 * Stable UUIDv5-style id derived from a track slug. Lets the seed
 * upsert deterministically across runs.
 */
function deterministicAssetId(scope: string): string {
  const h = createHash('sha256').update(scope).digest('hex');
  return [
    h.slice(0, 8),
    h.slice(8, 12),
    // Force version 4 marker for valid UUID; the seed never hashes
    // the version bits cryptographically — this is just a stable id.
    '4' + h.slice(13, 16),
    '8' + h.slice(17, 20),
    h.slice(20, 32),
  ].join('-');
}

/**
 * Download the demo MP3 once, cache to disk under
 * `packages/db/.seed-cache/stream-audio/`. `.gitignore`d.
 * Subsequent seed runs read from disk.
 */
async function ensureCachedAudio(track: DemoTrack): Promise<Buffer> {
  if (!existsSync(STREAM_AUDIO_CACHE)) {
    mkdirSync(STREAM_AUDIO_CACHE, { recursive: true });
  }
  const cachePath = join(STREAM_AUDIO_CACHE, `${track.slug}.mp3`);
  if (existsSync(cachePath) && statSync(cachePath).size > 0) {
    return readFileSync(cachePath);
  }
  console.log(`    ↓ downloading ${track.slug}.mp3 from SoundHelix`);
  const res = await fetch(track.source);
  if (!res.ok) {
    throw new Error(
      `Failed to download ${track.source}: ${res.status} ${res.statusText}`,
    );
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  writeFileSync(cachePath, buffer);
  return buffer;
}

/**
 * Download the demo album cover from picsum.photos once, cache it
 * to disk. Subsequent seed runs read from disk so we don't hammer
 * picsum.
 */
async function ensureCachedCover(album: DemoAlbum): Promise<Buffer> {
  if (!existsSync(STREAM_COVER_CACHE)) {
    mkdirSync(STREAM_COVER_CACHE, { recursive: true });
  }
  const cachePath = join(STREAM_COVER_CACHE, `${album.coverSeed}.jpg`);
  if (existsSync(cachePath) && statSync(cachePath).size > 0) {
    return readFileSync(cachePath);
  }
  const url = `https://picsum.photos/seed/${album.coverSeed}/800/800`;
  console.log(`    ↓ downloading cover ${album.coverSeed}.jpg from picsum`);
  // picsum 302-redirects to a CDN URL — `fetch` follows by default.
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Failed to download cover ${url}: ${res.status} ${res.statusText}`,
    );
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  writeFileSync(cachePath, buffer);
  return buffer;
}

async function seedStreamCatalogue(tenantId: string): Promise<void> {
  console.log('› seeding stream catalogue');
  const admin = createClient(
    serverEnv.NEXT_PUBLIC_SUPABASE_URL,
    serverEnv.SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  // Lazily import the stream schema — same indirection pattern as
  // shows above (modules → db is the only allowed direction).
  const { streamAlbums, streamTracks } = await import(
    '../../modules/src/stream/schema'
  );

  for (const album of DEMO_ALBUMS) {
    console.log(`  • ${album.title}`);

    // 1. Cover artwork: cache + upload to the public `tenant-assets`
    //    bucket, then insert/upsert the `assets` row. Deterministic
    //    asset id keyed off the album slug so re-runs upsert.
    const coverAssetId = deterministicAssetId(`${tenantId}:cover:${album.slug}`);
    const coverStorageKey = `tenants/${tenantId}/${coverAssetId}.jpg`;
    const coverBuffer = await ensureCachedCover(album);
    const { error: coverUploadErr } = await admin.storage
      .from(TENANT_ASSETS_BUCKET)
      .upload(coverStorageKey, coverBuffer, {
        contentType: 'image/jpeg',
        upsert: true,
      });
    if (coverUploadErr) {
      console.warn(
        `    ⚠ cover upload ${coverStorageKey}: ${coverUploadErr.message}`,
      );
    }
    await db
      .insert(assets)
      .values({
        id: coverAssetId,
        tenantId,
        storageKey: coverStorageKey,
        mimeType: 'image/jpeg',
        sizeBytes: coverBuffer.length,
        width: 800,
        height: 800,
      })
      .onConflictDoUpdate({
        target: assets.id,
        set: {
          storageKey: coverStorageKey,
          mimeType: 'image/jpeg',
          sizeBytes: coverBuffer.length,
          width: 800,
          height: 800,
        },
      });

    // 2. Album row, linked to the cover.
    await db
      .insert(streamAlbums)
      .values({
        id: album.id,
        tenantId,
        slug: album.slug,
        title: album.title,
        releaseDate: album.releaseDate,
        genre: album.genre,
        description: album.description,
        accent: album.accent,
        externalLinks: album.externalLinks,
        coverAssetId,
        position: album.position,
        visibility: 'public',
      })
      .onConflictDoUpdate({
        target: streamAlbums.id,
        set: {
          title: album.title,
          releaseDate: album.releaseDate,
          genre: album.genre,
          description: album.description,
          accent: album.accent,
          externalLinks: album.externalLinks,
          coverAssetId,
          position: album.position,
          visibility: 'public',
          updatedAt: sql`now()`,
        },
      });

    for (const track of album.tracks) {
      // Deterministic ids so re-runs upsert cleanly.
      const assetId = deterministicAssetId(`${tenantId}:audio:${track.slug}`);
      const trackId = deterministicAssetId(`${tenantId}:track:${track.slug}`);
      const storageKey = `tenants/${tenantId}/${assetId}.mp3`;

      // 1. Cache + upload audio to the private bucket (idempotent
      //    via Storage's `upsert: true`).
      const buffer = await ensureCachedAudio(track);
      const { error: uploadErr } = await admin.storage
        .from(STREAM_AUDIO_BUCKET)
        .upload(storageKey, buffer, {
          contentType: 'audio/mpeg',
          upsert: true,
        });
      if (uploadErr) {
        // Already-exists isn't an error when upsert is true; surface
        // any other failure loudly.
        console.warn(`    ⚠ upload ${storageKey}: ${uploadErr.message}`);
      }

      // 2. Insert the asset row.
      await db
        .insert(assets)
        .values({
          id: assetId,
          tenantId,
          storageKey,
          mimeType: 'audio/mpeg',
          sizeBytes: buffer.length,
        })
        .onConflictDoUpdate({
          target: assets.id,
          set: {
            storageKey,
            mimeType: 'audio/mpeg',
            sizeBytes: buffer.length,
          },
        });

      // 3. Insert the track row, linked to the asset.
      await db
        .insert(streamTracks)
        .values({
          id: trackId,
          tenantId,
          albumId: album.id,
          slug: track.slug,
          title: track.title,
          position: track.position,
          durationSec: track.durationSec,
          audioAssetId: assetId,
          visibility: 'public',
        })
        .onConflictDoUpdate({
          target: streamTracks.id,
          set: {
            albumId: album.id,
            title: track.title,
            position: track.position,
            durationSec: track.durationSec,
            audioAssetId: assetId,
            visibility: 'public',
            updatedAt: sql`now()`,
          },
        });
    }
  }
  console.log(
    `  ✓ ${DEMO_ALBUMS.length} albums, ${DEMO_ALBUMS.reduce((n, a) => n + a.tracks.length, 0)} tracks`,
  );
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

  // ── stream module ────────────────────────────────────────────
  // Populates `m_stream_albums` + `m_stream_tracks` for the demo
  // tenant, downloads + uploads SoundHelix MP3s to `tenant-audio`,
  // and links each track to its audio asset row. Idempotent: a
  // second run skips download/upload if the cached + uploaded
  // bytes are already in place.
  console.log('› checking stream catalog row');
  const [streamCatalog] = await db
    .select()
    .from(modules)
    .where(sql`${modules.slug} = 'stream'`);
  if (!streamCatalog) {
    console.warn(
      '  ⚠ stream catalog row missing — skipping stream seed. Run `pnpm modules:sync` to enable.',
    );
  } else {
    console.log('› enabling stream module for demo tenant');
    await db
      .insert(tenantModules)
      .values({
        tenantId: DEMO_TENANT_ID,
        moduleSlug: 'stream',
        settings: {},
      })
      .onConflictDoNothing();

    await seedStreamCatalogue(DEMO_TENANT_ID);
  }

  console.log('› replacing demo home-page blocks');
  // Blocks are positional; simplest idempotent path is "blow away and
  // re-insert" within this one page. Safe because nothing else edits
  // demo tenant's home page.
  //
  // Curated demo set: one block per visitor-facing surface a freshly-
  // signed-up artist would want — hero banner, stream's
  // featured-album + latest-release + discography-grid, and shows'
  // upcoming-shows. Configs use each block's defaults so dropping
  // them onto a real tenant later (or unsetting per-block fields in
  // the dashboard) behaves identically. Every block's `useData`
  // hook tolerates an empty/auto config — so even if the stream or
  // shows seeds skipped above, the blocks render placeholders rather
  // than throwing.
  await db.delete(pageBlocks).where(sql`${pageBlocks.pageId} = ${DEMO_PAGE_ID}`);

  type BlockSeed = {
    moduleSlug: string;
    blockSlug: string;
    moduleVersion: number;
    config: Record<string, unknown>;
  };
  const homeBlocks: BlockSeed[] = [
    {
      moduleSlug: 'hero',
      blockSlug: 'hero',
      moduleVersion: hero.version,
      config: {
        headline: 'Hello from the demo artist',
        subtitle:
          'A walkthrough of every module — hero, stream, shows. Edit me in /dashboard/pages.',
        align: 'center',
      },
    },
  ];
  if (streamCatalog) {
    homeBlocks.push(
      {
        moduleSlug: 'stream',
        blockSlug: 'featured-album',
        moduleVersion: streamCatalog.version,
        // Empty albumId → falls back to the latest release.
        config: { albumId: '', layout: 'card', showTracklist: false },
      },
      {
        moduleSlug: 'stream',
        blockSlug: 'latest-release',
        moduleVersion: streamCatalog.version,
        config: { heading: 'Latest release', cta: 'both' },
      },
      {
        moduleSlug: 'stream',
        blockSlug: 'discography-grid',
        moduleVersion: streamCatalog.version,
        config: {
          heading: 'Discography',
          albumIds: 'all',
          columns: 3,
          sort: 'newest',
        },
      },
    );
  }
  if (showsCatalog) {
    homeBlocks.push({
      moduleSlug: 'shows',
      blockSlug: 'upcoming-shows',
      moduleVersion: showsCatalog.version,
      config: { heading: 'Upcoming shows', limit: 5 },
    });
  }

  for (let i = 0; i < homeBlocks.length; i++) {
    await db.insert(pageBlocks).values({
      pageId: DEMO_PAGE_ID,
      position: i,
      ...homeBlocks[i]!,
    });
  }
  console.log(`  ✓ ${homeBlocks.length} blocks on home page`);

  console.log('✓ seeded — http://demo.localhost:3000 should render,');
  console.log(`  and logging in as ${serverEnv.TEST_USER_EMAIL ?? '(no test user)'} at /login should populate /dashboard`);
  process.exit(0);
}

main().catch((err) => {
  console.error('✗ db:seed failed');
  console.error(err);
  process.exit(1);
});
