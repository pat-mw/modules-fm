import { notFound } from 'next/navigation';

import { resolveTenant } from '@modules-fm/tenant';

import {
  loadShareLink,
  recordShareLinkAccess,
  resolveAlbumShare,
  resolveTrackShare,
} from '../server/share-links';
import { getStreamSettings } from '../server/get-settings';
import { AlbumDetailClient } from './AlbumDetailClient';
import { TrackDetailClient } from './TrackDetailClient';

/**
 * Anonymous share-link resolver — `/share/<shareId>` on every
 * tenant host. Slice I per `update_16_streaming-spec.md` §6.
 *
 * Flow:
 *   1. Resolve tenant from host (shared cache entry with the rest
 *      of `(modules)`).
 *   2. `loadShareLink` validates the row exists, isn't revoked,
 *      and hasn't expired. Missing / revoked / expired all surface
 *      as `notFound()` — same as a real 404 so the response can't
 *      be used to enumerate link state.
 *   3. Cross-check the link's `tenantId` matches the host's tenant
 *      id. Defence-in-depth against URL mangling.
 *   4. Bump `accessCount` + `lastAccessedAt` (fire-and-forget; a
 *      counter failure never blocks playback).
 *   5. Branch on `scope` and hand the resolved payload to the
 *      existing detail clients. Visibility filters are bypassed
 *      inside `resolveTrackShare` / `resolveAlbumShare` — the
 *      link is the auth.
 */
export async function SharePage({
  params,
}: {
  params: Promise<{ host: string; shareId: string }>;
}) {
  const { host, shareId } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) notFound();

  const link = await loadShareLink(shareId);
  if (!link) notFound();
  if (link.tenantId !== tenant.id) notFound();

  void recordShareLinkAccess(link.id);

  const settings = getStreamSettings(tenant);

  if (link.scope === 'track') {
    const payload = await resolveTrackShare(link);
    if (!payload) notFound();
    return (
      <TrackDetailClient
        track={payload.track}
        album={payload.album}
        artist={tenant.name}
        accentTint={settings.accentTint}
      />
    );
  }

  // album scope
  const payload = await resolveAlbumShare(link);
  if (!payload) notFound();
  return (
    <AlbumDetailClient
      album={payload.album}
      tracks={payload.tracks}
      artist={tenant.name}
      otherAlbums={[]}
      accentTint={settings.accentTint}
    />
  );
}
