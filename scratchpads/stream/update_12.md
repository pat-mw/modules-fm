# update_12 — slice E.5 step 6: re-skin the 5 stream blocks

## Goal

Re-skin the five `stream` blocks (`featured-album`, `latest-release`,
`discography-grid`, `track-list`, `mini-player`) so they compose
against the audio-ui primitives that the public `/music` routes
already use. Since update_11 fixed theme inheritance at the primitive
level, the blocks inherit those fixes for free — buttons,
backgrounds, and waveforms now read correctly off the tenant theme.

The route components in `packages/modules/src/stream/routes/*Client.tsx`
were already on the new primitives (update_10). The blocks were still
hand-rolling thumbnails, headings, and CTA buttons against
`bg-card` / `bg-primary` literals — visually inconsistent with the
routes and one extra surface to keep in sync on every theme change.

## What changed

### `featured-album`

- New `Client.tsx` — wraps `<AlbumCard variant="feature">` and bridges
  `onPlay` / `onOpen` to `useAudioStore.setQueueAndPlay` /
  `useRouter().push`. When `config.showTracklist` is true, appends a
  flat `<TrackRow>` list under the card with the same per-album accent
  the album-detail route uses.
- `Render.tsx` — collapsed from a hero/card branch with bespoke
  layouts to a thin RSC shell that hands resolved data to the client
  island. The schema's `layout` enum (`hero` | `card`) is now a no-op
  — both render the `feature` variant. Kept on the schema for
  backwards compatibility on existing tenant block configs (will retire
  with the next block-version bump).
- Deleted `Play.tsx` — its dispatch logic moved into the new
  `Client.tsx` and the visible button comes from `<AlbumCard>`'s
  built-in shadcn `<Button>`s.

### `latest-release`

- New `Client.tsx` — wraps `<AlbumCard variant="feature">`. The
  `config.cta` enum (`open` | `play` | `both`) maps to which of
  `onPlay` / `onOpen` are passed; `<AlbumCard>` only renders the
  corresponding button when its handler is present, so the existing
  knob keeps working without any new prop on the primitive.
- `Render.tsx` — thin RSC shell, same pattern as `featured-album`.
  Heading is rendered by the block (RSC) above the card so it stays
  in document flow above the client island.
- Deleted `PlayCta.tsx`.

### `discography-grid`

- New `Client.tsx` — grid of `<AlbumCard variant="tile">`. `onOpen`
  navigates to the album detail route; `onPlay` is a placeholder that
  clears the queue and routes to the album page (the block doesn't
  load tracks for each grid album yet — slice F lights up the real
  Play→queue path once the loader yields a `tracksByAlbumId` map).
- `Render.tsx` — thin RSC shell, defers grid markup to the client.

### `track-list` and `mini-player`

- No code changes. Both already composed against the new primitives
  (`<TrackRow>` and `<LiveMiniPlayer>` respectively) and inherit the
  update_11 theme fixes for free.
- Confirmed `mini-player`'s wrapper class (`rounded-2xl border border-border/60 bg-card/30`)
  uses Tailwind utilities that resolve at use site — theme-clean.

## Decisions made

- **Use `feature` variant for both `featured-album` layouts.** The
  primitive already covers the visual hero treatment the
  `layout='hero'` branch was hand-rolling, and the original
  `layout='card'` branch was a horizontal-tracklist variant whose
  `showTracklist` knob can be honoured by appending `<TrackRow>` rows
  under the same `feature` card. Collapsing the layout discriminator
  keeps one path through the block instead of two.
- **`discography-grid` Play FAB navigates rather than queues.** The
  block's `useData` hook only yields `albums` — it doesn't fetch each
  album's tracks. Wiring `onPlay → setQueueAndPlay` would need a
  per-album track lookup; rather than introduce that load fan-out
  here, the FAB drops the visitor on the album detail route where the
  album header's Play button takes over. Slice F replaces this with a
  real onPlay path once the loader returns track manifests.
- **Don't bump the block schema versions.** The re-skin doesn't change
  any persisted config shape — the `layout`, `cta`, and `columns`
  fields all keep their existing values and continue to behave
  consistently from the artist's POV. A version bump now would force
  an empty migration on every tenant page that uses these blocks for
  no behavioural change.
- **Heading rendered by RSC, card by client.** Splitting the heading
  out of the client island means the heading stays a static server-
  rendered DOM node and SEO crawlers index it without needing the
  client bundle.

## Verification

- `pnpm -w typecheck` 13/13 green.
- Block barrels (`featured-album/index.ts`, `latest-release/index.ts`,
  `discography-grid/index.ts`) still re-export the same shape — no
  Editor / useData / schema changes needed.
- Route smoke checks (cached): `curl /music`, `/music/albums/...`,
  `/music/tracks/...` all returned 200. The `/` route returned 500
  because the local Supabase Docker stack wasn't running at the time
  — environmental, unrelated to this change.
- Visual verification per-block needs the page builder UI (drag a
  `featured-album` / `latest-release` / `discography-grid` onto a
  page) — same as update_11, the preview MCP can't navigate to
  `demo.localhost`. Belongs to the next session's eyeball pass.

## Open questions / blockers

- **`featured-album.layout`** is now a no-op enum. Worth a follow-up
  to either retire it (block-version bump + migration) or repurpose
  it (e.g. `hero` keeps `feature` variant, `card` switches to `row`
  variant for compact embeds). Current call: defer until a real use
  case for the second layout shows up.
- **`discography-grid` Play FAB** uses `setQueue([])` to clear any
  in-flight queue before navigating. Mildly weird — a true "no-op
  Play" would be better. Pending slice F's loader change anyway.

## State

complete — all five blocks composed against audio-ui primitives. Theme
fixes from update_11 cascade through automatically.

## For the next session (slice F — real Drizzle schema)

Read `update_07.md` (slice E.5 plan) + `update_11.md` + this file.
Slice F lands the real `m_stream_albums` / `m_stream_tracks` /
`m_stream_track_assets` Drizzle tables. Migration drops the `accent`
column onto `m_stream_albums` (per slice E.5 — albums need accents
for waveform/EQ surfaces). Real oRPC procedures replace the slice-D
mocks. Tenant scoping at every query. RLS policies. UI is already
landed and theme-clean — slice F is purely the data plumbing layer.

A literal real-browser eyeball pass on `demo.localhost:3000/music`
(route surfaces) and a page-builder drop of each block on a custom
page is still owed from update_11 + update_12. Worth doing before
slice F to confirm theme inheritance + block visuals before the data
substrate moves.
