'use client';

import { useEffect, useState } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { RouterClient } from '@orpc/server';
import { GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';
import {
  AssetPicker,
  type AssetPickerOrpc,
} from '@modules-fm/ui/components/blocks/asset-picker';
import { Button } from '@modules-fm/ui/components/button';
import {
  DialogDrawer,
  DialogDrawerContent,
  DialogDrawerDescription,
  DialogDrawerFooter,
  DialogDrawerHeader,
  DialogDrawerTitle,
} from '@modules-fm/ui/components/dialog-drawer';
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
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';
import { Textarea } from '@modules-fm/ui/components/textarea';
import { formatShowDateShort } from '@modules-fm/ui/lib/format';

import type { Show } from '../schema';
import type { showsRouter } from '../server/orpc';

type ShowsClient = RouterClient<{
  modules: {
    shows: {
      list: typeof showsRouter.list;
      create: typeof showsRouter.create;
      update: typeof showsRouter.update;
      remove: typeof showsRouter.remove;
      reorder: typeof showsRouter.reorder;
    };
  };
}> & AssetPickerOrpc;

/**
 * Slugify a title heuristically: lowercase, drop non-alnum-or-hyphen,
 * collapse runs of hyphens, trim leading/trailing hyphens, cap at 80
 * chars to match the router's slug regex bound. Used by the create
 * dialog to pre-fill the slug field as the artist types the title.
 * Editable — overwriting kills the auto-fill until the user retypes
 * the title from scratch.
 */
function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

/**
 * Format a Date for `<input type="datetime-local">` (YYYY-MM-DDTHH:mm).
 * Always uses local time — `datetime-local` is timezone-naive by
 * design. Save path coerces back to a Date which Postgres stores as
 * UTC.
 */
function toDatetimeLocal(d: Date | string | null | undefined): string {
  if (!d) return '';
  const dt = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

type ShowFormValues = {
  slug: string;
  title: string;
  startsAt: string;
  endsAt: string;
  venue: string;
  city: string;
  country: string;
  description: string;
  ticketUrl: string;
  coverAssetId: string | null;
};

const emptyForm: ShowFormValues = {
  slug: '',
  title: '',
  startsAt: '',
  endsAt: '',
  venue: '',
  city: '',
  country: '',
  description: '',
  ticketUrl: '',
  coverAssetId: null,
};

function showToFormValues(show: Show): ShowFormValues {
  return {
    slug: show.slug,
    title: show.title,
    startsAt: toDatetimeLocal(show.startsAt),
    endsAt: toDatetimeLocal(show.endsAt),
    venue: show.venue,
    city: show.city,
    country: show.country ?? '',
    description: show.description ?? '',
    ticketUrl: show.ticketUrl ?? '',
    coverAssetId: show.coverAssetId,
  };
}

/**
 * Dashboard Manager for the shows module.
 *
 * - List of all shows (past + upcoming) ordered by drag-position.
 * - "New show" dialog with full create form (slug auto-populated
 *   from title, datetime-local inputs, AssetPicker for cover image,
 *   markdown textarea for description).
 * - Click a row → Edit dialog (same form, prefilled).
 * - Trash icon → AlertDialog confirm → delete.
 * - Drag handle → reorder via `modules.shows.reorder` with
 *   optimistic local-state update; revert on error.
 */
export function ShowsManager() {
  const orpcClient = useModuleOrpc() as ShowsClient | null;
  const queryClient = useQueryClient();

  const list = useQuery({
    queryKey: ['shows', 'list', { includePast: true }],
    queryFn: async (): Promise<Show[]> => {
      if (!orpcClient) return [];
      return orpcClient.modules.shows.list({ includePast: true }) as Promise<Show[]>;
    },
    enabled: orpcClient !== null,
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [editingShow, setEditingShow] = useState<Show | null>(null);
  const [deletingShow, setDeletingShow] = useState<Show | null>(null);

  // Local optimistic order — survives until the next list refetch.
  const [optimisticOrder, setOptimisticOrder] = useState<string[] | null>(null);
  const data = list.data ?? [];
  const ordered = optimisticOrder
    ? optimisticOrder
        .map((id) => data.find((s) => s.id === id))
        .filter((s): s is Show => Boolean(s))
    : data;
  // Clear optimistic order when server refetch lands.
  useEffect(() => {
    if (list.isFetching) return;
    setOptimisticOrder(null);
  }, [list.dataUpdatedAt, list.isFetching]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  );

  const reorderMut = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!orpcClient) throw new Error('no orpc');
      return orpcClient.modules.shows.reorder({ ids });
    },
    onError: () => {
      toast.error('Reorder failed');
      setOptimisticOrder(null);
      void list.refetch();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['shows', 'list'] });
    },
  });

  const removeMut = useMutation({
    mutationFn: async (id: string) => {
      if (!orpcClient) throw new Error('no orpc');
      return orpcClient.modules.shows.remove({ id });
    },
    onSuccess: () => {
      toast.success('Show deleted');
      void queryClient.invalidateQueries({ queryKey: ['shows', 'list'] });
    },
    onError: (err) => {
      toast.error(`Delete failed: ${err instanceof Error ? err.message : String(err)}`);
    },
  });

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldIdx = ordered.findIndex((s) => s.id === active.id);
    const newIdx = ordered.findIndex((s) => s.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;
    const next = arrayMove(ordered, oldIdx, newIdx).map((s) => s.id);
    setOptimisticOrder(next);
    reorderMut.mutate(next);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Mobile: title + count stack on top, "New show" button gets its
          own full-width row underneath. Desktop: original side-by-side
          layout. Same fold pattern as mobile-optimisation slice 06. */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold">Shows</h3>
          <p className="text-muted-foreground text-sm">
            {/* `list.isPending` is the right "we don't yet have a
                snapshot" gate. `isLoading` would also flip true on
                background refetches and flicker the count between
                renders. */}
            {list.isPending
              ? 'Loading…'
              : ordered.length === 0
                ? 'No shows yet.'
                : `${ordered.length} show${ordered.length === 1 ? '' : 's'}, drag to reorder.`}
          </p>
        </div>
        <Button
          onClick={() => setCreateOpen(true)}
          disabled={!orpcClient}
          className="w-full sm:w-auto"
        >
          <Plus className="mr-2 size-4" />
          New show
        </Button>
      </div>

      {list.isPending ? (
        // Skeleton while the first list query is in flight. Avoids the
        // "No shows yet" → real data flash that the user flagged: the
        // empty-state used to render unconditionally on `length === 0`,
        // including during the initial pending state.
        <ul
          className="border-border/60 flex flex-col gap-1 rounded-md border p-1"
          aria-busy="true"
          aria-live="polite"
        >
          {[0, 1, 2].map((i) => (
            <li
              key={i}
              className="bg-card flex items-center gap-2 rounded-md p-2"
            >
              <div className="bg-muted size-6 shrink-0 animate-pulse rounded" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="bg-muted h-4 w-1/2 animate-pulse rounded" />
                <div className="bg-muted h-3 w-3/4 animate-pulse rounded" />
              </div>
              <div className="bg-muted size-9 shrink-0 animate-pulse rounded" />
              <div className="bg-muted size-9 shrink-0 animate-pulse rounded" />
            </li>
          ))}
          <span className="sr-only">Loading shows…</span>
        </ul>
      ) : ordered.length > 0 ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={ordered.map((s) => s.id)}
            strategy={verticalListSortingStrategy}
          >
            <ul className="border-border/60 flex flex-col gap-1 rounded-md border p-1">
              {ordered.map((show) => (
                <ShowRow
                  key={show.id}
                  show={show}
                  onEdit={() => setEditingShow(show)}
                  onDelete={() => setDeletingShow(show)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      ) : (
        <div className="border-border/60 flex flex-col items-center gap-2 rounded-lg border border-dashed p-12 text-center">
          <p className="text-sm font-medium">No shows yet</p>
          <p className="text-muted-foreground text-sm">
            Click &ldquo;New show&rdquo; to add your first gig.
          </p>
        </div>
      )}

      <ShowFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        initial={emptyForm}
        title="New show"
        submitLabel="Create show"
        autoSlug
        orpcClient={orpcClient}
        onSubmit={async (values) => {
          if (!orpcClient) throw new Error('no orpc');
          await orpcClient.modules.shows.create({
            slug: values.slug,
            title: values.title,
            startsAt: new Date(values.startsAt),
            endsAt: values.endsAt ? new Date(values.endsAt) : null,
            venue: values.venue,
            city: values.city,
            country: values.country || null,
            description: values.description || null,
            ticketUrl: values.ticketUrl || null,
            coverAssetId: values.coverAssetId,
          });
          toast.success('Show created');
          setCreateOpen(false);
          void queryClient.invalidateQueries({ queryKey: ['shows', 'list'] });
        }}
      />

      <ShowFormDialog
        open={editingShow !== null}
        onOpenChange={(open) => {
          if (!open) setEditingShow(null);
        }}
        initial={editingShow ? showToFormValues(editingShow) : emptyForm}
        title="Edit show"
        submitLabel="Save changes"
        orpcClient={orpcClient}
        onSubmit={async (values) => {
          if (!orpcClient || !editingShow) throw new Error('no orpc / no edit target');
          await orpcClient.modules.shows.update({
            id: editingShow.id,
            slug: values.slug,
            title: values.title,
            startsAt: new Date(values.startsAt),
            endsAt: values.endsAt ? new Date(values.endsAt) : null,
            venue: values.venue,
            city: values.city,
            country: values.country || null,
            description: values.description || null,
            ticketUrl: values.ticketUrl || null,
            coverAssetId: values.coverAssetId,
          });
          toast.success('Show updated');
          setEditingShow(null);
          void queryClient.invalidateQueries({ queryKey: ['shows', 'list'] });
        }}
      />

      <AlertDialog
        open={deletingShow !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingShow(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this show?</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingShow?.title} on{' '}
              {deletingShow ? formatShowDateShort(deletingShow.startsAt) : ''}.
              This can&rsquo;t be undone — the show row and its URL will disappear.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deletingShow) {
                  removeMut.mutate(deletingShow.id);
                  setDeletingShow(null);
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

function ShowRow({
  show,
  onEdit,
  onDelete,
}: {
  show: Show;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const sortable = useSortable({ id: show.id });
  const style = {
    transform: CSS.Translate.toString(sortable.transform),
    transition: sortable.transition,
  };
  return (
    <li
      ref={sortable.setNodeRef}
      style={style}
      className="bg-card hover:bg-accent/30 flex items-center gap-2 rounded-md p-2 transition-colors"
    >
      <button
        type="button"
        className="text-muted-foreground hover:text-foreground shrink-0 cursor-grab p-1"
        aria-label="Drag to reorder"
        {...sortable.attributes}
        {...sortable.listeners}
      >
        <GripVertical className="size-4" />
      </button>
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Title + slug-pill: pill is hidden on mobile (the title already
            implies the slug, and the pill was wrapping mid-row at narrow
            widths). Re-appears at sm. Title always truncates. */}
        <div className="flex min-w-0 items-center gap-2">
          <p className="truncate font-medium">{show.title}</p>
          <span className="bg-muted text-muted-foreground hidden shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] sm:inline-block">
            /{show.slug}
          </span>
        </div>
        <p className="text-muted-foreground truncate text-xs">
          {formatShowDateShort(show.startsAt)} · {show.venue}, {show.city}
        </p>
      </div>
      {/* Action buttons stay visible at every viewport — `shrink-0` so a
          long title can't push them off-screen. */}
      <Button
        variant="ghost"
        size="icon"
        onClick={onEdit}
        aria-label="Edit"
        className="shrink-0"
      >
        <Pencil className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={onDelete}
        aria-label="Delete"
        className="text-muted-foreground hover:text-destructive shrink-0"
      >
        <Trash2 className="size-4" />
      </Button>
    </li>
  );
}

function ShowFormDialog({
  open,
  onOpenChange,
  initial,
  title,
  submitLabel,
  autoSlug = false,
  orpcClient,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: ShowFormValues;
  title: string;
  submitLabel: string;
  autoSlug?: boolean;
  orpcClient: ShowsClient | null;
  onSubmit: (values: ShowFormValues) => Promise<void>;
}) {
  const [values, setValues] = useState<ShowFormValues>(initial);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoSlugTouched, setAutoSlugTouched] = useState(false);

  // Reset form when `open` flips true. Comparing with initial prevents
  // mid-dialog setState loops.
  useEffect(() => {
    if (open) {
      setValues(initial);
      setError(null);
      setAutoSlugTouched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const patch = (next: Partial<ShowFormValues>) =>
    setValues((v) => ({ ...v, ...next }));

  return (
    // `drawerDesktop` forces the Drawer variant at every viewport.
    // The form is too tall for a centered desktop dialog (date inputs,
    // address fields, asset picker, markdown textarea). The drawer
    // caps at 92dvh and scrolls its body internally — header / form
    // fields / footer all share the inner scrolling container.
    <DialogDrawer drawerDesktop open={open} onOpenChange={onOpenChange}>
      <DialogDrawerContent>
        <DialogDrawerHeader>
          <DialogDrawerTitle>{title}</DialogDrawerTitle>
          <DialogDrawerDescription>
            Fill the gig details. Markdown supported in the description.
          </DialogDrawerDescription>
        </DialogDrawerHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setSubmitting(true);
            setError(null);
            try {
              await onSubmit(values);
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err));
            } finally {
              setSubmitting(false);
            }
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="show-title">Title</Label>
            <Input
              id="show-title"
              value={values.title}
              onChange={(e) => {
                const t = e.target.value;
                if (autoSlug && !autoSlugTouched) {
                  patch({ title: t, slug: slugify(t) });
                } else {
                  patch({ title: t });
                }
              }}
              required
              maxLength={200}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="show-slug">URL slug</Label>
            <Input
              id="show-slug"
              value={values.slug}
              onChange={(e) => {
                setAutoSlugTouched(true);
                patch({ slug: e.target.value });
              }}
              required
              maxLength={80}
              pattern="^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$"
              placeholder="spring-tour-london"
            />
            <p className="text-muted-foreground text-xs">
              Used for the public URL: /shows/{values.slug || '…'}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="show-starts">Start date / time</Label>
              <Input
                id="show-starts"
                type="datetime-local"
                value={values.startsAt}
                onChange={(e) => patch({ startsAt: e.target.value })}
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="show-ends">End (optional)</Label>
              <Input
                id="show-ends"
                type="datetime-local"
                value={values.endsAt}
                onChange={(e) => patch({ endsAt: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="show-venue">Venue</Label>
              <Input
                id="show-venue"
                value={values.venue}
                onChange={(e) => patch({ venue: e.target.value })}
                required
                maxLength={200}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="show-city">City</Label>
              <Input
                id="show-city"
                value={values.city}
                onChange={(e) => patch({ city: e.target.value })}
                required
                maxLength={100}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="show-country">Country (optional)</Label>
            <Input
              id="show-country"
              value={values.country}
              onChange={(e) => patch({ country: e.target.value })}
              maxLength={100}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="show-ticket">Ticket URL (optional)</Label>
            <Input
              id="show-ticket"
              type="url"
              value={values.ticketUrl}
              onChange={(e) => patch({ ticketUrl: e.target.value })}
              placeholder="https://…"
              maxLength={2048}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label>Cover image (optional)</Label>
            {orpcClient ? (
              <AssetPicker
                assetId={values.coverAssetId}
                onChange={(id) => patch({ coverAssetId: id })}
                orpcClient={orpcClient}
              />
            ) : null}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="show-description">Description (markdown, optional)</Label>
            <Textarea
              id="show-description"
              value={values.description}
              onChange={(e) => patch({ description: e.target.value })}
              rows={6}
              maxLength={10_000}
            />
          </div>
          {error ? (
            <p className="text-destructive text-sm">{error}</p>
          ) : null}
          <DialogDrawerFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving…' : submitLabel}
            </Button>
          </DialogDrawerFooter>
        </form>
      </DialogDrawerContent>
    </DialogDrawer>
  );
}
