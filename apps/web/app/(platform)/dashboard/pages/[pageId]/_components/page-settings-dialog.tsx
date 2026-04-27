'use client';

import { useState, useTransition } from 'react';
import { Trash2 } from 'lucide-react';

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
  deletePageFromBuilder,
  unpublishPage,
} from '../_actions';
import { useBuilder } from './builder-context';

/**
 * Gear-icon dialog for page-level actions that don't belong in the
 * block inspector: title / slug edits, unpublish, and delete. Inspector
 * stays block-scoped per plan §8; top bar focuses on navigation +
 * publish state.
 *
 * Title / slug edits write to the **local draft** (not the server)
 * via `useBuilder().updatePageMeta`. The dialog's "Save" button
 * closes the modal — the real flush to the server is either the
 * top-bar primary action or the floating dirty banner's Save. This
 * keeps the single local-first-then-commit seam.
 *
 * Unpublish / delete still call their server actions directly —
 * they're status / lifecycle transitions, not draft edits.
 */
/**
 * Controlled by the TopBar so the same dialog can be opened from the
 * desktop gear icon and from the mobile kebab menu's "Page settings"
 * item. The dialog itself doesn't render a trigger — callers wire one
 * (or two) up and pass the resulting `open` / `onOpenChange` here.
 */
export function PageSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const { state, setPageStatus, updatePageMeta } = useBuilder();
  const [title, setTitle] = useState(state.page.title);
  const [slug, setSlug] = useState(state.page.slug);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const setOpen = onOpenChange;

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setTitle(state.page.title);
      setSlug(state.page.slug);
      setError(null);
    }
  };

  const onSave = () => {
    setError(null);
    startTransition(async () => {
      const nextTitle = title.trim();
      const nextSlug = slug.trim();
      const patch: { title?: string; slug?: string } = {};
      if (nextTitle !== state.page.title) patch.title = nextTitle;
      if (nextSlug !== state.page.slug) patch.slug = nextSlug;
      if (Object.keys(patch).length === 0) {
        setOpen(false);
        return;
      }
      const result = await updatePageMeta(patch);
      if (result.ok) {
        setOpen(false);
      } else {
        setError(result.error);
      }
    });
  };

  const onUnpublish = () => {
    startTransition(async () => {
      await unpublishPage(state.page.id);
      setPageStatus('draft');
      setOpen(false);
    });
  };

  const onDelete = () => {
    if (
      !window.confirm(
        'Delete this page? This removes the page and all its blocks. Cannot be undone.',
      )
    ) {
      return;
    }
    startTransition(async () => {
      await deletePageFromBuilder(state.page.id);
      // Redirect runs inside the action; control never returns here.
    });
  };

  return (
    <DialogDrawer open={open} onOpenChange={handleOpenChange}>
      <DialogDrawerContent>
        <DialogDrawerHeader>
          <DialogDrawerTitle>Page settings</DialogDrawerTitle>
          <DialogDrawerDescription>
            Rename the page, change its slug, unpublish, or delete it.
          </DialogDrawerDescription>
        </DialogDrawerHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="page-settings-title">Title</Label>
            <Input
              id="page-settings-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={isPending}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="page-settings-slug">Slug</Label>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground font-mono text-sm">/</span>
              <Input
                id="page-settings-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                disabled={isPending}
              />
            </div>
            <p className="text-muted-foreground text-xs">
              Public URL becomes{' '}
              <span className="font-mono">
                /{slug === 'home' ? '' : slug}
              </span>
              . The <code className="font-mono">home</code> slug renders at
              the site root.
            </p>
          </div>

          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}

          <div className="border-border/60 flex flex-col gap-2 rounded-md border p-3">
            <p className="text-sm font-medium">Danger zone</p>
            {state.page.status === 'published' ? (
              <Button
                variant="outline"
                size="sm"
                onClick={onUnpublish}
                disabled={isPending}
              >
                Unpublish page
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              onClick={onDelete}
              disabled={isPending}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-4" />
              Delete this page
            </Button>
          </div>
        </div>

        <DialogDrawerFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button onClick={onSave} disabled={isPending}>
            {isPending ? 'Saving…' : 'Save'}
          </Button>
        </DialogDrawerFooter>
      </DialogDrawerContent>
    </DialogDrawer>
  );
}
