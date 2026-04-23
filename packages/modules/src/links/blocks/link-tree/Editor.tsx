'use client';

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
import { GripVertical, Plus, Trash2 } from 'lucide-react';
import { nanoid } from 'nanoid';

import type { BlockEditorProps } from '@modules-fm/module-kit';
import { Button } from '@modules-fm/ui/components/button';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';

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
 * ### Drag-reorder
 *
 * @dnd-kit DnD context is scoped to this editor — independent of the
 * canvas's and the page-outline's contexts. Items are uniform height,
 * so the
 * [`CSS.Translate.toString`](https://github.com/clauderic/dnd-kit/issues/117) vs.
 * `CSS.Transform.toString` squash bug doesn't visually manifest here —
 * but we use `Translate` anyway per the slice E ground rule, to keep
 * every dnd-kit call site consistent and to avoid future items-of-
 * differing-heights surprises.
 *
 * `PointerSensor` uses an 8px activation distance so single clicks on
 * the grip hit the button instead of starting a drag.
 *
 * ### Array-config pattern — the reusable bit
 *
 * The shape here (controlled config + per-item row component +
 * DndContext scoped to the editor) is what `shows`'s `featured-show`
 * block and any future list-shaped block will copy. Keep it generic:
 * no link-specific state lives outside `config`.
 */
export function LinkTreeEditor({
  config,
  onChange,
}: BlockEditorProps<LinkTreeConfig>) {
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

function LinkRow({
  item,
  onUpdate,
  onRemove,
}: {
  item: LinkItem;
  onUpdate: (next: Partial<LinkItem>) => void;
  onRemove: () => void;
}) {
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
      <Input
        value={item.url}
        placeholder="https://…"
        onChange={(e) => onUpdate({ url: e.target.value })}
        className="ml-7"
      />
    </div>
  );
}
