'use client';

import { useState, useTransition } from 'react';
import { Plus } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@modules-fm/ui/components/dialog';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';

import { createPage } from '../_actions';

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

export function CreatePageDialog() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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
    const trimmedSlug = slug.trim();
    if (!trimmedTitle || !trimmedSlug) {
      setError('Title and slug are both required.');
      return;
    }
    startTransition(async () => {
      const result = await createPage({
        title: trimmedTitle,
        slug: trimmedSlug,
      });
      if (result && !result.ok) {
        setError(result.error);
      }
      // On success, `createPage` calls `redirect(...)` internally —
      // control never returns here.
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" />
          New page
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Create a new page</DialogTitle>
            <DialogDescription>
              Pages render at your tenant URL plus the slug. Slugs can
              only contain lowercase letters, numbers, and hyphens.
            </DialogDescription>
          </DialogHeader>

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
                  placeholder="about"
                  disabled={isPending}
                />
              </div>
            </div>
          </div>

          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? 'Creating…' : 'Create page'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
