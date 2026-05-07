'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { RouterClient } from '@orpc/server';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Link as LinkIcon,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';
import { clientEnv } from '@modules-fm/env/client';
import { getTenantPublicUrl } from '@modules-fm/tenant/host';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@modules-fm/ui/components/alert-dialog';
import { Badge } from '@modules-fm/ui/components/badge';
import { Button } from '@modules-fm/ui/components/button';
import {
  DialogDrawer,
  DialogDrawerContent,
  DialogDrawerDescription,
  DialogDrawerFooter,
  DialogDrawerHeader,
  DialogDrawerTitle,
} from '@modules-fm/ui/components/dialog-drawer';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';
import {
  SortableDragHandle,
  SortableItem,
  SortableList,
} from '@modules-fm/ui/components/sortable-list';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@modules-fm/ui/components/tabs';

import type { streamRouter } from '../server/orpc';
import type { AlbumRow, TrackRow } from '../server/types';
import { AlbumEditorDialog } from './AlbumEditorDialog';
import { TrackEditorDialog } from './TrackEditorDialog';

/**
 * Slice H + I dashboard Manager UI.
 *
 * Three tabs:
 *   - **Albums** — list with per-row visibility toggle, edit drawer,
 *     delete confirm, and drag-reorder via `albumsReorder`.
 *   - **Tracks** — list grouped by album (plus a "Singles" group)
 *     with per-row visibility toggle, edit drawer, delete confirm,
 *     "Share" action that opens a `<DialogDrawer>` share-link
 *     creator, and per-group drag-reorder via `tracksReorder`.
 *   - **Share links** — list of every active link, with copy URL
 *     and revoke (DialogDrawer confirm).
 *
 * Drag-reorder lives **outside** drawers to dodge the
 * vaul/dnd-kit gesture collision documented in the slice plan —
 * the SortableList primitive activates on a dedicated handle
 * (`<SortableDragHandle>`) which forwards `attributes` +
 * `listeners` from the sortable context.
 *
 * Share-link URLs are built via `getTenantPublicUrl(tenant)` so the
 * dashboard (running at the platform host) emits a copy-able full
 * URL pointing at the tenant. Dev tunnel mode is detected on
 * `window.location.host` and substituted with a tunnel-style URL
 * carrying `?_tenant=<slug>`.
 */

/**
 * Narrowed StreamClient — only the procedures Manager hits. Defined
 * by composing two slices:
 *
 *   1. The stream module's own router (inferred locally), wrapped in
 *      `RouterClient` so each handler becomes a callable client method.
 *   2. The platform-level shapes for `tenants.get` and the assets
 *      router, structurally typed to avoid pulling the platform-side
 *      `AppRouter` into a module package (which would create a
 *      circular dep — the appRouter composes module routers).
 */
type StreamClient = RouterClient<{
  modules: {
    stream: {
      albums: typeof streamRouter.albums;
      tracksAll: typeof streamRouter.tracksAll;
      albumCreate: typeof streamRouter.albumCreate;
      albumUpdate: typeof streamRouter.albumUpdate;
      albumRemove: typeof streamRouter.albumRemove;
      albumsReorder: typeof streamRouter.albumsReorder;
      trackCreate: typeof streamRouter.trackCreate;
      trackUpdate: typeof streamRouter.trackUpdate;
      trackRemove: typeof streamRouter.trackRemove;
      tracksReorder: typeof streamRouter.tracksReorder;
      shareLinks: {
        list: typeof streamRouter.shareLinks.list;
        create: typeof streamRouter.shareLinks.create;
        revoke: typeof streamRouter.shareLinks.revoke;
      };
    };
  };
}> & {
  tenants: {
    get: () => Promise<{
      tenant: { id: string; slug: string; primaryDomain: string | null };
      role: string | null;
    }>;
  };
  assets: {
    list: () => Promise<
      Array<{
        id: string;
        storageKey: string;
        mimeType: string;
        width: number | null;
        height: number | null;
      }>
    >;
    signUpload: (input: {
      filename: string;
      mimeType: string;
      sizeBytes: number;
    }) => Promise<{
      assetId: string;
      assetClass: 'image' | 'audio';
      bucket: string;
      storageKey: string;
      uploadUrl: string;
      token: string;
    }>;
    register: (input: {
      assetId: string;
      storageKey: string;
      mimeType: string;
      sizeBytes: number;
      width?: number | null;
      height?: number | null;
    }) => Promise<unknown>;
    delete: (input: { assetId: string }) => Promise<unknown>;
  };
};

const ALBUMS_KEY = ['stream', 'manager', 'albums'];
const TRACKS_KEY = ['stream', 'manager', 'tracks'];
const SHARE_LINKS_KEY = ['stream', 'manager', 'share-links'];
const TENANT_KEY = ['stream', 'manager', 'tenant'];

export function StreamManager() {
  const orpc = useModuleOrpc() as unknown as StreamClient | null;
  if (!orpc) return <ManagerLoading />;
  return <ManagerInner orpc={orpc} />;
}

function ManagerLoading() {
  return (
    <div className="text-muted-foreground flex h-32 items-center justify-center text-sm">
      <Loader2 className="mr-2 size-4 animate-spin" /> Loading…
    </div>
  );
}

function ManagerInner({ orpc }: { orpc: StreamClient }) {
  const albumsQuery = useQuery({
    queryKey: ALBUMS_KEY,
    queryFn: () => orpc.modules.stream.albums(),
  });
  const tracksQuery = useQuery({
    queryKey: TRACKS_KEY,
    queryFn: () => orpc.modules.stream.tracksAll(),
  });
  const tenantQuery = useQuery({
    queryKey: TENANT_KEY,
    queryFn: () => orpc.tenants.get(),
  });

  const tenantHostUrl = useMemo(() => {
    const tenant = tenantQuery.data?.tenant;
    if (!tenant) return null;
    // Dev tunnel mode: when the dashboard itself is being viewed
    // through a tunnel (`*.ts.net`, `*.trycloudflare.com`,
    // `*.ngrok*`), prefer the tunnel origin + `?_tenant=<slug>`
    // routing rather than the canonical `<slug>.modules.fm` host
    // — the canonical host doesn't resolve from a phone on the
    // tailnet, but the tunnel itself does.
    if (typeof window !== 'undefined') {
      const host = window.location.host;
      const isTunnel =
        host.endsWith('.ts.net') ||
        host.endsWith('.trycloudflare.com') ||
        /\.ngrok(-free)?\.(app|io)$/.test(host);
      if (isTunnel) {
        return `${window.location.origin}/?_tenant=${tenant.slug}`;
      }
    }
    return getTenantPublicUrl(tenant, clientEnv.NEXT_PUBLIC_ROOT_DOMAIN);
  }, [tenantQuery.data]);

  return (
    <Tabs defaultValue="albums" className="w-full">
      <TabsList>
        <TabsTrigger value="albums">Albums</TabsTrigger>
        <TabsTrigger value="tracks">Tracks</TabsTrigger>
        <TabsTrigger value="share-links">Share links</TabsTrigger>
      </TabsList>

      <TabsContent value="albums" className="pt-4">
        <AlbumsList
          orpc={orpc}
          albums={albumsQuery.data ?? []}
          loading={albumsQuery.isLoading}
        />
      </TabsContent>
      <TabsContent value="tracks" className="pt-4">
        <TracksList
          orpc={orpc}
          tracks={tracksQuery.data ?? []}
          albums={albumsQuery.data ?? []}
          loading={tracksQuery.isLoading}
          tenantHostUrl={tenantHostUrl}
        />
      </TabsContent>
      <TabsContent value="share-links" className="pt-4">
        <ShareLinksList
          orpc={orpc}
          tracks={tracksQuery.data ?? []}
          albums={albumsQuery.data ?? []}
          tenantHostUrl={tenantHostUrl}
        />
      </TabsContent>
    </Tabs>
  );
}

/* ─── Albums tab ─────────────────────────────────────────────── */

function AlbumsList({
  orpc,
  albums,
  loading,
}: {
  orpc: StreamClient;
  albums: AlbumRow[];
  loading: boolean;
}) {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState<AlbumRow | null>(null);
  const [deletingAlbum, setDeletingAlbum] = useState<AlbumRow | null>(null);

  // Local optimistic order, cleared once the server refetch lands.
  const [optimisticOrder, setOptimisticOrder] = useState<string[] | null>(null);
  const ordered = optimisticOrder
    ? optimisticOrder
        .map((id) => albums.find((a) => a.id === id))
        .filter((a): a is AlbumRow => Boolean(a))
    : albums;

  const update = useMutation({
    mutationFn: (
      input: Parameters<StreamClient['modules']['stream']['albumUpdate']>[0],
    ) => orpc.modules.stream.albumUpdate(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ALBUMS_KEY }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => orpc.modules.stream.albumRemove({ id }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ALBUMS_KEY });
      void qc.invalidateQueries({ queryKey: TRACKS_KEY });
    },
  });
  const reorder = useMutation({
    mutationFn: (ids: string[]) =>
      orpc.modules.stream.albumsReorder({ ids }),
    onError: () => {
      setOptimisticOrder(null);
      toast.error('Reorder failed');
      void qc.invalidateQueries({ queryKey: ALBUMS_KEY });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ALBUMS_KEY }),
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-medium">
            {loading ? 'Loading…' : `${ordered.length} album${ordered.length === 1 ? '' : 's'}`}
          </h3>
          <p className="text-muted-foreground text-xs">
            {ordered.length > 0 ? 'Drag the handle to reorder.' : null}
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="w-full sm:w-auto">
          <Plus className="mr-1 size-4" /> New album
        </Button>
      </div>

      {loading ? (
        <ManagerLoading />
      ) : ordered.length === 0 ? (
        <p className="text-muted-foreground py-8 text-center text-sm">
          No albums yet — click &ldquo;New album&rdquo; to add one.
        </p>
      ) : (
        <SortableList
          items={ordered}
          onChange={(next) => {
            const ids = next.map((a) => a.id);
            setOptimisticOrder(ids);
            reorder.mutate(ids);
          }}
          className="border-border/60 divide-border/50 overflow-hidden rounded-md border divide-y"
          renderItem={(album) => (
            <SortableItem id={album.id} className="bg-card hover:bg-accent/30 flex items-center gap-2 px-2 py-2">
              <SortableDragHandle />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{album.title}</span>
                <span className="text-muted-foreground text-xs">
                  {album.releaseDate || 'no release date'} · {album.genre ?? 'no genre'}
                </span>
              </div>
              <VisibilityToggle
                value={album.visibility}
                onChange={(visibility) =>
                  update.mutate(
                    { id: album.id, visibility },
                    {
                      onSuccess: () =>
                        toast.success(`Album "${album.title}" is now ${visibility}`),
                    },
                  )
                }
                disabled={update.isPending}
              />
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setEditingAlbum(album)}
                aria-label={`Edit ${album.title}`}
              >
                <Pencil className="size-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setDeletingAlbum(album)}
                aria-label={`Delete ${album.title}`}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-4" />
              </Button>
            </SortableItem>
          )}
        />
      )}

      <AlbumEditorDialog
        mode="create"
        album={null}
        open={createOpen}
        onOpenChange={setCreateOpen}
        orpc={orpc}
      />
      <AlbumEditorDialog
        mode="edit"
        album={editingAlbum}
        open={editingAlbum !== null}
        onOpenChange={(o) => {
          if (!o) setEditingAlbum(null);
        }}
        orpc={orpc}
      />

      <AlertDialog
        open={deletingAlbum !== null}
        onOpenChange={(o) => {
          if (!o) setDeletingAlbum(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this album?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deletingAlbum?.title}&rdquo; will be removed and any
              tracks assigned to it will lose their album link
              (cascade-delete via the schema). This can&rsquo;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deletingAlbum) {
                  remove.mutate(deletingAlbum.id, {
                    onSuccess: () =>
                      toast.success(`Album "${deletingAlbum.title}" deleted`),
                  });
                  setDeletingAlbum(null);
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ─── Tracks tab ─────────────────────────────────────────────── */

function TracksList({
  orpc,
  tracks,
  albums,
  loading,
  tenantHostUrl,
}: {
  orpc: StreamClient;
  tracks: TrackRow[];
  albums: AlbumRow[];
  loading: boolean;
  tenantHostUrl: string | null;
}) {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [createDefaultAlbum, setCreateDefaultAlbum] = useState<string | null>(
    null,
  );
  const [editingTrack, setEditingTrack] = useState<TrackRow | null>(null);
  const [deletingTrack, setDeletingTrack] = useState<TrackRow | null>(null);
  const [shareTarget, setShareTarget] = useState<TrackRow | null>(null);

  // Per-album local optimistic order. Keyed by `albumId ?? '__singles__'`.
  const [optimisticByAlbum, setOptimisticByAlbum] = useState<
    Record<string, string[]>
  >({});

  const update = useMutation({
    mutationFn: (
      input: Parameters<StreamClient['modules']['stream']['trackUpdate']>[0],
    ) => orpc.modules.stream.trackUpdate(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: TRACKS_KEY }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => orpc.modules.stream.trackRemove({ id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: TRACKS_KEY }),
  });
  const reorder = useMutation({
    mutationFn: (input: { albumId: string | null; ids: string[] }) =>
      orpc.modules.stream.tracksReorder(input),
    onError: () => {
      setOptimisticByAlbum({});
      toast.error('Reorder failed');
      void qc.invalidateQueries({ queryKey: TRACKS_KEY });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: TRACKS_KEY }),
  });

  // Reset optimistic state when fresh server data lands.
  useEffect(() => {
    if (!loading) setOptimisticByAlbum({});
  }, [tracks, loading]);

  if (loading) return <ManagerLoading />;

  // Group tracks by album, plus a "singles" virtual group.
  const albumById = new Map(albums.map((a) => [a.id, a]));
  const groups: Array<{ key: string; label: string; albumId: string | null; tracks: TrackRow[] }> = [];
  for (const album of albums) {
    const tracksInAlbum = tracks
      .filter((t) => t.albumId === album.id)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    if (tracksInAlbum.length > 0) {
      groups.push({
        key: `album:${album.id}`,
        label: album.title,
        albumId: album.id,
        tracks: tracksInAlbum,
      });
    }
  }
  const singles = tracks
    .filter((t) => t.albumId === null)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  if (singles.length > 0) {
    groups.push({
      key: 'singles',
      label: 'Singles',
      albumId: null,
      tracks: singles,
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-sm font-medium">
          {tracks.length} track{tracks.length === 1 ? '' : 's'}
        </h3>
        <Button
          onClick={() => {
            setCreateDefaultAlbum(null);
            setCreateOpen(true);
          }}
          className="w-full sm:w-auto"
        >
          <Plus className="mr-1 size-4" /> New track
        </Button>
      </div>

      {tracks.length === 0 ? (
        <p className="text-muted-foreground py-8 text-center text-sm">
          No tracks yet — click &ldquo;New track&rdquo; to add one.
        </p>
      ) : (
        groups.map((group) => {
          const optimisticIds = optimisticByAlbum[group.key];
          const ordered = optimisticIds
            ? optimisticIds
                .map((id) => group.tracks.find((t) => t.id === id))
                .filter((t): t is TrackRow => Boolean(t))
            : group.tracks;
          return (
            <div key={group.key} className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 px-1">
                <h4 className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                  {group.label}
                </h4>
                {group.albumId !== null ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setCreateDefaultAlbum(group.albumId);
                      setCreateOpen(true);
                    }}
                  >
                    <Plus className="mr-1 size-3" /> Add to album
                  </Button>
                ) : null}
              </div>
              <SortableList
                items={ordered}
                onChange={(next) => {
                  const ids = next.map((t) => t.id);
                  setOptimisticByAlbum((prev) => ({
                    ...prev,
                    [group.key]: ids,
                  }));
                  reorder.mutate({ albumId: group.albumId, ids });
                }}
                className="border-border/60 divide-border/50 overflow-hidden rounded-md border divide-y"
                renderItem={(track) => (
                  <SortableItem
                    id={track.id}
                    className="bg-card hover:bg-accent/30 flex items-center gap-2 px-2 py-2"
                  >
                    <SortableDragHandle />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{track.title}</span>
                      <span className="text-muted-foreground truncate text-xs">
                        {track.albumId
                          ? (albumById.get(track.albumId)?.title ?? 'unknown album')
                          : 'Single'}
                        {track.audioAssetId ? null : ' · no audio uploaded'}
                      </span>
                    </div>
                    <VisibilityToggle
                      value={track.visibility}
                      onChange={(v) =>
                        update.mutate(
                          { id: track.id, visibility: v },
                          {
                            onSuccess: () =>
                              toast.success(`"${track.title}" is now ${v}`),
                          },
                        )
                      }
                      disabled={update.isPending}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setShareTarget(track)}
                      aria-label={`Share ${track.title}`}
                    >
                      <LinkIcon className="size-3" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => setEditingTrack(track)}
                      aria-label={`Edit ${track.title}`}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => setDeletingTrack(track)}
                      aria-label={`Delete ${track.title}`}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </SortableItem>
                )}
              />
            </div>
          );
        })
      )}

      <TrackEditorDialog
        mode="create"
        track={null}
        defaultAlbumId={createDefaultAlbum}
        albums={albums}
        open={createOpen}
        onOpenChange={setCreateOpen}
        orpc={orpc}
      />
      <TrackEditorDialog
        mode="edit"
        track={editingTrack}
        albums={albums}
        open={editingTrack !== null}
        onOpenChange={(o) => {
          if (!o) setEditingTrack(null);
        }}
        orpc={orpc}
      />

      <AlertDialog
        open={deletingTrack !== null}
        onOpenChange={(o) => {
          if (!o) setDeletingTrack(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this track?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deletingTrack?.title}&rdquo; will be removed. The
              audio file stays in storage; this only deletes the track
              row.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deletingTrack) {
                  remove.mutate(deletingTrack.id, {
                    onSuccess: () =>
                      toast.success(`"${deletingTrack.title}" deleted`),
                  });
                  setDeletingTrack(null);
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {shareTarget ? (
        <CreateShareLinkDialog
          orpc={orpc}
          target={{ kind: 'track', id: shareTarget.id, label: shareTarget.title }}
          tenantHostUrl={tenantHostUrl}
          onClose={() => setShareTarget(null)}
        />
      ) : null}
    </div>
  );
}

/* ─── Share links tab ───────────────────────────────────────── */

function ShareLinksList({
  orpc,
  tracks,
  albums,
  tenantHostUrl,
}: {
  orpc: StreamClient;
  tracks: TrackRow[];
  albums: AlbumRow[];
  tenantHostUrl: string | null;
}) {
  const qc = useQueryClient();
  const linksQuery = useQuery({
    queryKey: SHARE_LINKS_KEY,
    queryFn: () => orpc.modules.stream.shareLinks.list(),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => orpc.modules.stream.shareLinks.revoke({ id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: SHARE_LINKS_KEY }),
  });

  const [revokingId, setRevokingId] = useState<string | null>(null);

  if (linksQuery.isLoading) return <ManagerLoading />;
  const links = linksQuery.data ?? [];

  if (links.length === 0) {
    return (
      <p className="text-muted-foreground py-8 text-center text-sm">
        No share links yet. Open a track in the Tracks tab and click
        the link icon to create one.
      </p>
    );
  }

  const trackById = new Map(tracks.map((t) => [t.id, t]));
  const albumById = new Map(albums.map((a) => [a.id, a]));
  const revokingLink = revokingId
    ? links.find((l) => l.id === revokingId) ?? null
    : null;

  return (
    <div className="flex flex-col divide-y rounded-md border">
      {links.map((link) => {
        const targetName =
          link.scope === 'track'
            ? (link.trackId && trackById.get(link.trackId)?.title) ?? '(deleted track)'
            : (link.albumId && albumById.get(link.albumId)?.title) ?? '(deleted album)';
        const url = shareUrlFor(tenantHostUrl, link.id);
        return (
          <div
            key={link.id}
            className="flex items-center justify-between gap-3 px-3 py-2"
          >
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium">
                {link.label ?? targetName}
              </span>
              <span className="text-muted-foreground truncate text-xs">
                {link.scope} · {targetName} · accessed{' '}
                {link.accessCount} time{link.accessCount === 1 ? '' : 's'}
                {link.expiresAt
                  ? ` · expires ${new Date(link.expiresAt).toLocaleDateString()}`
                  : ''}
              </span>
            </div>
            <CopyButton url={url} />
            <Button
              size="icon"
              variant="ghost"
              onClick={() => setRevokingId(link.id)}
              disabled={revoke.isPending}
              className="text-muted-foreground hover:text-destructive"
              aria-label="Revoke link"
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        );
      })}

      <RevokeShareLinkDialog
        link={revokingLink}
        onCancel={() => setRevokingId(null)}
        onConfirm={(id) => {
          revoke.mutate(id, {
            onSuccess: () => toast.success('Share link revoked'),
          });
          setRevokingId(null);
        }}
      />
    </div>
  );
}

/* ─── Create-share-link dialog ──────────────────────────────── */

function CreateShareLinkDialog({
  orpc,
  target,
  tenantHostUrl,
  onClose,
}: {
  orpc: StreamClient;
  target: { kind: 'track' | 'album'; id: string; label: string };
  tenantHostUrl: string | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [label, setLabel] = useState('');
  const [created, setCreated] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: (
      input: Parameters<StreamClient['modules']['stream']['shareLinks']['create']>[0],
    ) => orpc.modules.stream.shareLinks.create(input),
    onSuccess: (row) => {
      qc.invalidateQueries({ queryKey: SHARE_LINKS_KEY });
      if (row) setCreated(shareUrlFor(tenantHostUrl, row.id));
    },
  });

  return (
    <DialogDrawer open onOpenChange={(o) => !o && onClose()}>
      <DialogDrawerContent>
        <DialogDrawerHeader>
          <DialogDrawerTitle>Share &ldquo;{target.label}&rdquo;</DialogDrawerTitle>
          <DialogDrawerDescription>
            Anyone with this link can play the {target.kind} without
            logging in. Revoke it any time from the Share links tab.
          </DialogDrawerDescription>
        </DialogDrawerHeader>

        {created ? (
          <div className="flex flex-col gap-3">
            <div className="bg-muted flex items-center gap-2 rounded-md p-3 text-sm">
              <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
              <span className="min-w-0 flex-1 truncate font-mono text-xs">
                {created}
              </span>
              <CopyButton url={created} />
            </div>
            <DialogDrawerFooter>
              <Button onClick={onClose}>Done</Button>
            </DialogDrawerFooter>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="share-label">Label (optional)</Label>
              <Input
                id="share-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="for Sarah — mix v3"
              />
            </div>
            {create.isError ? (
              <p className="text-destructive text-xs">
                {create.error instanceof Error
                  ? create.error.message
                  : 'Failed to create link'}
              </p>
            ) : null}
            <DialogDrawerFooter>
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button
                onClick={() =>
                  create.mutate({
                    scope: target.kind,
                    trackId: target.kind === 'track' ? target.id : undefined,
                    albumId: target.kind === 'album' ? target.id : undefined,
                    label: label.trim() || undefined,
                  })
                }
                disabled={create.isPending}
              >
                {create.isPending ? (
                  <>
                    <Loader2 className="mr-1 size-3 animate-spin" />
                    Creating…
                  </>
                ) : (
                  'Create link'
                )}
              </Button>
            </DialogDrawerFooter>
          </div>
        )}
      </DialogDrawerContent>
    </DialogDrawer>
  );
}

/* ─── Revoke confirmation ────────────────────────────────────── */

function RevokeShareLinkDialog({
  link,
  onCancel,
  onConfirm,
}: {
  link: { id: string; label: string | null; scope: 'track' | 'album' } | null;
  onCancel: () => void;
  onConfirm: (id: string) => void;
}) {
  return (
    <AlertDialog open={link !== null} onOpenChange={(o) => !o && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Revoke this share link?</AlertDialogTitle>
          <AlertDialogDescription>
            {link?.label ?? `This ${link?.scope ?? 'link'}`} will stop
            working immediately — anyone with the URL gets a 404.
            Revocation can&rsquo;t be undone (but you can always create
            a fresh link).
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              if (link) onConfirm(link.id);
            }}
          >
            Revoke
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/* ─── shared bits ─────────────────────────────────────────── */

function VisibilityToggle({
  value,
  onChange,
  disabled,
}: {
  value: 'public' | 'private';
  onChange: (v: 'public' | 'private') => void;
  disabled?: boolean;
}) {
  return (
    <Badge
      asChild
      variant={value === 'public' ? 'default' : 'secondary'}
      className="cursor-pointer select-none"
    >
      <button
        type="button"
        onClick={() => onChange(value === 'public' ? 'private' : 'public')}
        disabled={disabled}
      >
        {value === 'public' ? (
          <>
            <Eye className="mr-1 size-3" /> Public
          </>
        ) : (
          <>
            <EyeOff className="mr-1 size-3" /> Private
          </>
        )}
      </button>
    </Badge>
  );
}

function CopyButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          toast.success('Copied');
          setTimeout(() => setCopied(false), 1500);
        } catch {
          toast.error('Copy failed');
        }
      }}
    >
      {copied ? (
        <CheckCircle2 className="size-3" />
      ) : (
        <Copy className="size-3" />
      )}
    </Button>
  );
}

/**
 * Build the copy-able share URL. When the dashboard knows the
 * tenant's public host (the `tenants.get()` query has resolved),
 * return `<host>/share/<id>`. Otherwise fall back to a path-only
 * form that's still useful when pasted onto a tenant URL.
 */
function shareUrlFor(tenantHostUrl: string | null, shareId: string): string {
  if (!tenantHostUrl) return `/share/${shareId}`;
  // Dev tunnel mode injects `?_tenant=<slug>` into the URL — append
  // the share path before the query string so cookie + path order
  // round-trip correctly.
  try {
    const u = new URL(tenantHostUrl);
    u.pathname = `/share/${shareId}`;
    return u.toString();
  } catch {
    return `${tenantHostUrl.replace(/\/+$/, '')}/share/${shareId}`;
  }
}
