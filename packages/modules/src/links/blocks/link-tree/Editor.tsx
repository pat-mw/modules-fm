'use client';

import { useState } from 'react';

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
import { useQuery } from '@tanstack/react-query';
import { Files, GripVertical, Plus, Trash2 } from 'lucide-react';
import { nanoid } from 'nanoid';

import type { BlockEditorProps } from '@modules-fm/module-kit';
import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';
import type { CoreRouter } from '@modules-fm/module-kit/procedures';
import { Button } from '@modules-fm/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@modules-fm/ui/components/dropdown-menu';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@modules-fm/ui/components/tooltip';

import type { LinkItem, LinkTreeConfig } from './schema';

const MAX_ITEMS = 20;

/**
 * Client-side editor for the `link-tree` block.
 *
 * The builder owns the config state and persists on a 500ms debounce —
 * this component is pure controlled-value. Every mutation
 * (add / remove / reorder / field edit) fires `onChange(next)` with
 * the full config.
 *
 * ### Smart internal-path picker
 *
 * URLs in a link-tree can be external (`https://…`) or internal
 * (a path like `/about` pointing at another page on the same tenant
 * site). Artists rarely remember their own slugs; the picker
 * surfaces them inline:
 *
 * - Typing `/` as the first character of an URL auto-opens a
 *   dropdown of the tenant's other pages.
 * - A pages-icon button on the right of each URL input opens the
 *   same dropdown on click. Tooltip explains the affordance.
 * - Selecting a page fills the URL with `/` (home) or `/{slug}`.
 *
 * The dropdown is sourced from the `pages.list` oRPC procedure via
 * the `EditorOrpcProvider` context the inspector wraps around every
 * Editor mount. No pages prop — staying generic keeps the
 * `BlockEditorProps<TConfig>` contract clean for Editors that
 * don't need tenant data.
 *
 * ### Drag-reorder
 *
 * Scoped `<DndContext>`, PointerSensor with 8px activation, and
 * `CSS.Translate.toString(transform)` per the slice E ground rule.
 *
 * ### Array-config pattern — the reusable bit
 *
 * The shape here (controlled config + per-item row component +
 * DndContext scoped to the editor) is what `shows`'s `featured-show`
 * block and any future list-shaped block will copy.
 */
export function LinkTreeEditor({
  config,
  onChange,
}: BlockEditorProps<LinkTreeConfig>) {
  const orpcClient = useModuleOrpc<CoreRouter>();
  const pagesQuery = useQuery({
    queryKey: ['editor', 'pages', 'list'],
    queryFn: () =>
      orpcClient
        ? orpcClient.editor.pages.list()
        : Promise.resolve([] as PagesListResponse),
    enabled: orpcClient !== null,
    staleTime: 30_000,
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  );

  const patch = (next: Partial<LinkTreeConfig>) =>
    onChange({ ...config, ...next });

  const addItem = () => {
    if (config.items.length >= MAX_ITEMS) return;
    patch({
      items: [...config.items, { id: nanoid(), label: '', url: '' }],
    });
  };

  const updateItem = (id: string, next: Partial<LinkItem>) => {
    patch({
      items: config.items.map((i) => (i.id === id ? { ...i, ...next } : i)),
    });
  };

  const removeItem = (id: string) => {
    patch({ items: config.items.filter((i) => i.id !== id) });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = config.items.findIndex((i) => i.id === active.id);
    const newIndex = config.items.findIndex((i) => i.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    patch({ items: arrayMove(config.items, oldIndex, newIndex) });
  };

  const pages = pagesQuery.data ?? [];

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="link-tree-heading" className="text-sm font-medium">
          Heading
        </Label>
        <Input
          id="link-tree-heading"
          value={config.heading}
          placeholder="Optional heading"
          onChange={(e) => patch({ heading: e.target.value })}
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <Label className="text-sm font-medium">Links</Label>
          <span className="text-muted-foreground text-xs tabular-nums">
            {config.items.length} / {MAX_ITEMS}
          </span>
        </div>

        {config.items.length === 0 ? (
          <p className="text-muted-foreground border-border rounded-md border border-dashed px-3 py-4 text-center text-sm">
            No links yet — add one below.
          </p>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={config.items.map((i) => i.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="flex flex-col gap-2">
                {config.items.map((item) => (
                  <LinkRow
                    key={item.id}
                    item={item}
                    pages={pages}
                    onUpdate={(next) => updateItem(item.id, next)}
                    onRemove={() => removeItem(item.id)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={addItem}
        disabled={config.items.length >= MAX_ITEMS}
      >
        <Plus className="size-4" />
        Add link
      </Button>
    </div>
  );
}

type PagesListResponse = Array<{
  id: string;
  slug: string;
  title: string;
  status: 'draft' | 'published';
}>;

type PageEntry = PagesListResponse[number];

function pathForPage(page: Pick<PageEntry, 'slug'>): string {
  return page.slug === 'home' ? '/' : `/${page.slug}`;
}

function LinkRow({
  item,
  pages,
  onUpdate,
  onRemove,
}: {
  item: LinkItem;
  pages: PagesListResponse;
  onUpdate: (next: Partial<LinkItem>) => void;
  onRemove: () => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };

  /**
   * Auto-open the pages dropdown when the user types the first `/`
   * into an empty URL field. Don't re-open it once they've typed
   * further (e.g. `/ab` is a deliberate edit, not a fresh pick).
   */
  const handleUrlChange = (nextValue: string) => {
    const wasEmpty = item.url.length === 0;
    onUpdate({ url: nextValue });
    if (wasEmpty && nextValue === '/') setPickerOpen(true);
  };

  const selectPage = (page: PageEntry) => {
    onUpdate({ url: pathForPage(page) });
    setPickerOpen(false);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="border-border bg-card flex flex-col gap-2 rounded-md border p-2"
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="text-muted-foreground hover:bg-muted cursor-grab rounded p-1 active:cursor-grabbing"
          aria-label="Drag to reorder"
        >
          <GripVertical className="size-4" />
        </button>
        <Input
          value={item.label}
          placeholder="Label"
          onChange={(e) => onUpdate({ label: e.target.value })}
          className="flex-1"
        />
        <button
          type="button"
          onClick={onRemove}
          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive rounded-md p-1.5"
          aria-label="Remove link"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
      <div className="ml-7 flex items-center gap-1">
        <Input
          value={item.url}
          placeholder="https://… or /about"
          onChange={(e) => handleUrlChange(e.target.value)}
          className="flex-1"
        />
        <DropdownMenu open={pickerOpen} onOpenChange={setPickerOpen}>
          <Tooltip>
            <DropdownMenuTrigger asChild>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0"
                  aria-label="Link to one of your pages"
                >
                  <Files className="size-4" />
                </Button>
              </TooltipTrigger>
            </DropdownMenuTrigger>
            <TooltipContent side="left">
              Link to one of your pages
            </TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="min-w-[240px]">
            <DropdownMenuLabel className="text-muted-foreground text-[10px] tracking-[0.2em] uppercase">
              Your pages
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {pages.length === 0 ? (
              <p className="text-muted-foreground px-2 py-3 text-sm">
                No pages to link to yet.
              </p>
            ) : (
              pages.map((page) => (
                <DropdownMenuItem
                  key={page.id}
                  onSelect={() => selectPage(page)}
                  className="flex items-center gap-2"
                >
                  <span className="flex-1 truncate">{page.title}</span>
                  <span className="text-muted-foreground font-mono text-xs">
                    {pathForPage(page)}
                  </span>
                  <span
                    className={
                      page.status === 'published'
                        ? 'border-primary/30 bg-primary/15 text-primary inline-flex items-center rounded border px-1 py-0.5 font-mono text-[9px] tracking-[0.15em] uppercase'
                        : 'border-border bg-muted text-muted-foreground inline-flex items-center rounded border px-1 py-0.5 font-mono text-[9px] tracking-[0.15em] uppercase'
                    }
                  >
                    {page.status === 'published' ? 'Live' : 'Draft'}
                  </span>
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
