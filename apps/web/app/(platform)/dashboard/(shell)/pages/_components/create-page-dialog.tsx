'use client';

import Link from 'next/link';
import { useMemo, useState, useTransition } from 'react';
import { Plus } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';
import {
  DialogDrawer,
  DialogDrawerContent,
  DialogDrawerDescription,
  DialogDrawerFooter,
  DialogDrawerHeader,
  DialogDrawerTitle,
  DialogDrawerTrigger,
} from '@modules-fm/ui/components/dialog-drawer';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';

import { createPage } from '../_actions';

/**
 * The slug used for a tenant's root page. The public renderer at
 * `apps/web/app/s/[host]/[[...slug]]/page.tsx` resolves `/` to
 * `slug ?? 'home'`, so the home page is just a regular row with
 * `slug = 'home'`. The dialog accepts an empty slug from the
 * artist and translates it here on submit.
 */
const HOME_SLUG = 'home';

export type ExistingPageRef = {
  id: string;
  slug: string;
  title: string;
};

/**
 * Kebab-case a title for a default slug. Drops characters outside
 * `[a-z0-9-]` and collapses runs of whitespace/hyphens. Matches the
 * SLUG_SHAPE the oRPC handler enforces — not 1:1, but close enough
 * that the default rarely fails validation.
 */
function suggestSlug(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function CreatePageDialog({
  existingPages,
  reservedMountPaths,
}: {
  /**
   * Pages the tenant has already created. Used for two things:
   * (1) the inline collision warning that fires before the round
   * trip when the artist picks a slug already in use, and (2) the
   * deep-link to the colliding page so they can edit it directly
   * instead of guessing where it lives. The server-side check in
   * `pages.create` is still authoritative for the race window
   * (two tabs creating the same slug at once).
   */
  existingPages: readonly ExistingPageRef[];
  /**
   * Mount paths reserved by enabled modules' routes (e.g. `/shows`).
   * Comes from `@modules-fm/modules/mount-paths`'s
   * `RESERVED_MOUNT_PATHS`. Inline warning fires when the slug
   * resolves to one of these — same UX as the existing
   * page-collision warning, with a different copy. Server-side
   * `createPage` action enforces the same rule authoritatively.
   */
  reservedMountPaths: readonly string[];
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const pageBySlug = useMemo(() => {
    const map = new Map<string, ExistingPageRef>();
    for (const p of existingPages) map.set(p.slug.toLowerCase(), p);
    return map;
  }, [existingPages]);

  const reservedMountPathSet = useMemo(
    () => new Set(reservedMountPaths.map((p) => p.toLowerCase())),
    [reservedMountPaths],
  );

  // Effective slug the server will see. Empty user input → 'home'.
  const effectiveSlug = slug.trim().length === 0 ? HOME_SLUG : slug.trim();
  const isHomeMode = slug.trim().length === 0;
  const collisionPage = pageBySlug.get(effectiveSlug.toLowerCase()) ?? null;
  const slugCollision = collisionPage !== null;
  const reservedByModule = reservedMountPathSet.has(
    `/${effectiveSlug.toLowerCase()}`,
  );

  const handleTitleChange = (next: string) => {
    setTitle(next);
    if (!slugTouched) setSlug(suggestSlug(next));
  };

  const reset = () => {
    setTitle('');
    setSlug('');
    setSlugTouched(false);
    setError(null);
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Title is required.');
      return;
    }
    if (slugCollision) {
      // Helper text already explains the collision inline; this
      // toast-style error block is the fallback for the keyboard
      // submit path. Keep it terse — the helper has the link.
      setError(
        isHomeMode
          ? 'You already have a home page.'
          : `A page with slug "${effectiveSlug}" already exists.`,
      );
      return;
    }
    if (reservedByModule) {
      setError(
        `/${effectiveSlug} is reserved by a module's routes. Pick a different slug.`,
      );
      return;
    }
    startTransition(async () => {
      const result = await createPage({
        title: trimmedTitle,
        slug: effectiveSlug,
      });
      if (result && !result.ok) {
        setError(result.error);
      }
      // On success, `createPage` calls `redirect(...)` internally —
      // control never returns here.
    });
  };

  return (
    <DialogDrawer
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogDrawerTrigger asChild>
        <Button>
          <Plus className="size-4" />
          New page
        </Button>
      </DialogDrawerTrigger>
      <DialogDrawerContent>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <DialogDrawerHeader>
            <DialogDrawerTitle>Create a new page</DialogDrawerTitle>
            <DialogDrawerDescription>
              Pages render at your tenant URL plus the slug. Slugs can
              only contain lowercase letters, numbers, and hyphens.
              Leave the slug empty to make this your home page (the
              one that renders at <span className="font-mono">/</span>).
            </DialogDrawerDescription>
          </DialogDrawerHeader>

          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="new-page-title">Title</Label>
              <Input
                id="new-page-title"
                autoFocus
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="About the record"
                disabled={isPending}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="new-page-slug">Slug</Label>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground font-mono text-sm">/</span>
                <Input
                  id="new-page-slug"
                  value={slug}
                  onChange={(e) => {
                    setSlug(e.target.value);
                    setSlugTouched(true);
                  }}
                  placeholder="about (or leave empty for home)"
                  disabled={isPending}
                  aria-invalid={slugCollision || undefined}
                  aria-describedby="new-page-slug-helper"
                />
              </div>
              <p
                id="new-page-slug-helper"
                className={
                  slugCollision || reservedByModule
                    ? 'text-destructive text-xs'
                    : 'text-muted-foreground text-xs'
                }
              >
                {reservedByModule ? (
                  <>
                    <span className="font-mono">/{effectiveSlug}</span> is
                    reserved by a module&rsquo;s routes — pick a different
                    slug.
                  </>
                ) : slugCollision && collisionPage ? (
                  isHomeMode ? (
                    <>
                      You already have a home page —{' '}
                      <Link
                        href={`/dashboard/pages/${collisionPage.id}`}
                        className="underline underline-offset-2"
                      >
                        open &ldquo;{collisionPage.title}&rdquo; to edit it
                      </Link>
                      , or pick a different slug here for a new page.
                    </>
                  ) : (
                    <>
                      <span className="font-mono">/{effectiveSlug}</span> is
                      already used by{' '}
                      <Link
                        href={`/dashboard/pages/${collisionPage.id}`}
                        className="underline underline-offset-2"
                      >
                        &ldquo;{collisionPage.title}&rdquo;
                      </Link>
                      . Pick a different slug.
                    </>
                  )
                ) : isHomeMode ? (
                  <>
                    Your home page renders at{' '}
                    <span className="font-mono">/</span> (saved with slug{' '}
                    <span className="font-mono">home</span>).
                  </>
                ) : (
                  <>
                    Renders at <span className="font-mono">/{effectiveSlug}</span>.
                  </>
                )}
              </p>
            </div>
          </div>

          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}

          <DialogDrawerFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                isPending ||
                slugCollision ||
                reservedByModule ||
                title.trim().length === 0
              }
            >
              {isPending ? 'Creating…' : 'Create page'}
            </Button>
          </DialogDrawerFooter>
        </form>
      </DialogDrawerContent>
    </DialogDrawer>
  );
}
