'use client';

import { useState } from 'react';
import type { RouterClient } from '@orpc/server';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Copy, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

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

import type { streamRouter } from '../server/orpc';

/**
 * Reusable share-link create drawer. Lives outside Manager.tsx so it
 * can be invoked from anywhere a sharable resource is rendered:
 *
 *   - Manager Tracks tab — per-row link icon
 *   - Manager Albums tab — per-row link icon (album-scope share)
 *   - In-drawer `<AlbumTracksSection>` — per-row link icon
 *
 * The dialog itself doesn't fetch tenant host context — callers pass
 * `tenantHostUrl` (resolved once at the top of Manager.tsx) so the
 * copy-able URL renders fully-qualified.
 */

export const SHARE_LINKS_KEY = ['stream', 'manager', 'share-links'];

type ShareLinksClient = RouterClient<{
  modules: {
    stream: {
      shareLinks: {
        create: typeof streamRouter.shareLinks.create;
      };
    };
  };
}>;

export type ShareTarget = {
  kind: 'track' | 'album';
  id: string;
  label: string;
};

export function CreateShareLinkDialog({
  orpc,
  target,
  tenantHostUrl,
  onClose,
}: {
  orpc: ShareLinksClient;
  target: ShareTarget;
  tenantHostUrl: string | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [label, setLabel] = useState('');
  const [created, setCreated] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: (
      input: Parameters<
        ShareLinksClient['modules']['stream']['shareLinks']['create']
      >[0],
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
 * Build the copy-able share URL. When `tenantHostUrl` is known, return
 * `<host>/share/<id>`. Otherwise fall back to a path-only form that
 * still works pasted onto a tenant URL.
 */
export function shareUrlFor(
  tenantHostUrl: string | null,
  shareId: string,
): string {
  if (!tenantHostUrl) return `/share/${shareId}`;
  try {
    const u = new URL(tenantHostUrl);
    u.pathname = `/share/${shareId}`;
    return u.toString();
  } catch {
    return `${tenantHostUrl.replace(/\/+$/, '')}/share/${shareId}`;
  }
}
