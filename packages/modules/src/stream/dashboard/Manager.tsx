'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { RouterClient } from '@orpc/server';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Link as LinkIcon,
  Loader2,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';
import { Badge } from '@modules-fm/ui/components/badge';
import { Button } from '@modules-fm/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@modules-fm/ui/components/dialog';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@modules-fm/ui/components/tabs';

import type { streamRouter } from '../server/orpc';
import type { AlbumRow, TrackRow } from '../server/types';

/**
 * Slice H + I dashboard Manager UI.
 *
 * Three tabs:
 *   - **Albums** — read-only list with visibility toggle.
 *   - **Tracks** — read-only list with visibility toggle + per-row
 *     "Share" action that opens a `<CreateShareLinkDialog>`.
 *   - **Share links** — list of every active link, with revoke +
 *     copy URL.
 *
 * Full create/edit drawers (album/track new + edit) are post-this-
 * session work — slice F's seed populates the demo catalog and
 * slice G's `<AudioAssetPicker>` is wired into the (yet-unbuilt)
 * editor. Visibility flipping + share-link creation is enough to
 * demonstrate the slice F-I architecture end-to-end.
 *
 * Reads use TanStack Query (`useModuleOrpc()` returns the per-
 * tenant client); mutations invalidate the relevant query keys.
 */

// Narrow the orpc client typing to the procedures this Manager hits.
type StreamClient = RouterClient<{
  modules: {
    stream: {
      albums: typeof streamRouter.albums;
      tracksAll: typeof streamRouter.tracksAll;
      albumUpdate: typeof streamRouter.albumUpdate;
      trackUpdate: typeof streamRouter.trackUpdate;
      shareLinks: {
        list: typeof streamRouter.shareLinks.list;
        create: typeof streamRouter.shareLinks.create;
        revoke: typeof streamRouter.shareLinks.revoke;
      };
    };
  };
}>;

const ALBUMS_KEY = ['stream', 'manager', 'albums'];
const TRACKS_KEY = ['stream', 'manager', 'tracks'];
const SHARE_LINKS_KEY = ['stream', 'manager', 'share-links'];

export function StreamManager() {
  const orpc = useModuleOrpc() as StreamClient | null;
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

  return (
    <Tabs defaultValue="tracks" className="w-full">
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
        />
      </TabsContent>
      <TabsContent value="share-links" className="pt-4">
        <ShareLinksList
          orpc={orpc}
          tracks={tracksQuery.data ?? []}
          albums={albumsQuery.data ?? []}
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
  const update = useMutation({
    mutationFn: (input: Parameters<StreamClient['modules']['stream']['albumUpdate']>[0]) =>
      orpc.modules.stream.albumUpdate(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ALBUMS_KEY });
    },
  });

  if (loading) return <ManagerLoading />;
  if (albums.length === 0) {
    return (
      <p className="text-muted-foreground py-8 text-center text-sm">
        No albums yet. Slice H's create-album drawer ships next.
      </p>
    );
  }

  return (
    <div className="flex flex-col divide-y rounded-md border">
      {albums.map((a) => (
        <div
          key={a.id}
          className="flex items-center justify-between gap-3 px-3 py-2"
        >
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-medium">{a.title}</span>
            <span className="text-muted-foreground text-xs">
              {a.releaseDate || 'no release date'} · {a.genre ?? 'no genre'}
            </span>
          </div>
          <VisibilityToggle
            value={(a as AlbumRow & { visibility?: 'public' | 'private' }).visibility ?? 'public'}
            onChange={(visibility) =>
              update.mutate(
                { id: a.id, visibility },
                {
                  onSuccess: () =>
                    toast.success(
                      `Album "${a.title}" is now ${visibility}`,
                    ),
                },
              )
            }
            disabled={update.isPending}
          />
        </div>
      ))}
    </div>
  );
}

/* ─── Tracks tab ─────────────────────────────────────────────── */

function TracksList({
  orpc,
  tracks,
  albums,
  loading,
}: {
  orpc: StreamClient;
  tracks: TrackRow[];
  albums: AlbumRow[];
  loading: boolean;
}) {
  const qc = useQueryClient();
  const [shareTarget, setShareTarget] = useState<TrackRow | null>(null);

  const update = useMutation({
    mutationFn: (input: Parameters<StreamClient['modules']['stream']['trackUpdate']>[0]) =>
      orpc.modules.stream.trackUpdate(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: TRACKS_KEY });
    },
  });

  if (loading) return <ManagerLoading />;
  if (tracks.length === 0) {
    return (
      <p className="text-muted-foreground py-8 text-center text-sm">
        No tracks yet. Use the create-track drawer to add one.
      </p>
    );
  }

  const albumById = new Map(albums.map((a) => [a.id, a]));

  return (
    <>
      <div className="flex flex-col divide-y rounded-md border">
        {tracks.map((t) => {
          const visibility =
            (t as TrackRow & { visibility?: 'public' | 'private' }).visibility ??
            'public';
          const album = t.albumId ? albumById.get(t.albumId) : null;
          return (
            <div
              key={t.id}
              className="flex items-center justify-between gap-3 px-3 py-2"
            >
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{t.title}</span>
                <span className="text-muted-foreground text-xs">
                  {album ? album.title : 'Single'}
                  {t.audioUrl
                    ? null
                    : ' · no audio uploaded'}
                </span>
              </div>
              <VisibilityToggle
                value={visibility}
                onChange={(v) =>
                  update.mutate(
                    { id: t.id, visibility: v },
                    {
                      onSuccess: () =>
                        toast.success(`"${t.title}" is now ${v}`),
                    },
                  )
                }
                disabled={update.isPending}
              />
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShareTarget(t)}
              >
                <LinkIcon className="mr-1 size-3" />
                Share
              </Button>
            </div>
          );
        })}
      </div>

      {shareTarget ? (
        <CreateShareLinkDialog
          orpc={orpc}
          target={{ kind: 'track', id: shareTarget.id, label: shareTarget.title }}
          onClose={() => setShareTarget(null)}
        />
      ) : null}
    </>
  );
}

/* ─── Share links tab ───────────────────────────────────────── */

function ShareLinksList({
  orpc,
  tracks,
  albums,
}: {
  orpc: StreamClient;
  tracks: TrackRow[];
  albums: AlbumRow[];
}) {
  const qc = useQueryClient();
  const linksQuery = useQuery({
    queryKey: SHARE_LINKS_KEY,
    queryFn: () => orpc.modules.stream.shareLinks.list(),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => orpc.modules.stream.shareLinks.revoke({ id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: SHARE_LINKS_KEY });
    },
  });

  if (linksQuery.isLoading) return <ManagerLoading />;
  const links = linksQuery.data ?? [];

  if (links.length === 0) {
    return (
      <p className="text-muted-foreground py-8 text-center text-sm">
        No share links yet. Open a track in the Tracks tab and click
        Share to create one.
      </p>
    );
  }

  const trackById = new Map(tracks.map((t) => [t.id, t]));
  const albumById = new Map(albums.map((a) => [a.id, a]));

  return (
    <div className="flex flex-col divide-y rounded-md border">
      {links.map((link) => {
        const targetName =
          link.scope === 'track'
            ? (link.trackId && trackById.get(link.trackId)?.title) ?? '(deleted track)'
            : (link.albumId && albumById.get(link.albumId)?.title) ?? '(deleted album)';
        const url = shareUrlFor(link.id);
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
              size="sm"
              variant="ghost"
              onClick={() => {
                if (
                  window.confirm(
                    'Revoke this share link? Anyone with the URL will get a 404.',
                  )
                ) {
                  revoke.mutate(link.id, {
                    onSuccess: () => toast.success('Share link revoked'),
                  });
                }
              }}
              disabled={revoke.isPending}
            >
              <Trash2 className="size-3" />
            </Button>
          </div>
        );
      })}
    </div>
  );
}

/* ─── Create-share-link dialog ──────────────────────────────── */

function CreateShareLinkDialog({
  orpc,
  target,
  onClose,
}: {
  orpc: StreamClient;
  target: { kind: 'track' | 'album'; id: string; label: string };
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [label, setLabel] = useState('');
  const [created, setCreated] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: (input: Parameters<StreamClient['modules']['stream']['shareLinks']['create']>[0]) =>
      orpc.modules.stream.shareLinks.create(input),
    onSuccess: (row) => {
      qc.invalidateQueries({ queryKey: SHARE_LINKS_KEY });
      if (row) setCreated(shareUrlFor(row.id));
    },
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share &ldquo;{target.label}&rdquo;</DialogTitle>
          <DialogDescription>
            Anyone with this link can play the {target.kind} without logging
            in. Revoke it any time from the Share links tab.
          </DialogDescription>
        </DialogHeader>

        {created ? (
          <div className="flex flex-col gap-3">
            <div className="bg-muted flex items-center gap-2 rounded-md p-3 text-sm">
              <CheckCircle2 className="size-4 text-emerald-500" />
              <span className="flex-1 truncate font-mono text-xs">{created}</span>
              <CopyButton url={created} />
            </div>
            <Button onClick={onClose}>Done</Button>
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
            {create.isError ? (
              <p className="text-destructive text-xs">
                {create.error instanceof Error
                  ? create.error.message
                  : 'Failed to create link'}
              </p>
            ) : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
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
 * Path for a share link. Returns the tenant-host-relative path
 * `/share/<shareId>`. The dashboard renders at the **platform**
 * host, not the tenant host, so a fully-qualified URL would need
 * to know the tenant's canonical hostname (slug.modules.fm OR
 * `tenant.primaryDomain` OR a dev tunnel host). Slice I ships the
 * path-only form; a follow-up adds full URL synthesis once the
 * tenant-host helper exists in `@modules-fm/tenant`.
 *
 * For dev testing through the Tailscale tunnel, paste the path
 * onto the tunnel root URL with `?_tenant=demo`:
 *   `https://<tunnel>/share/<id>?_tenant=demo`
 */
function shareUrlFor(shareId: string): string {
  return `/share/${shareId}`;
}
