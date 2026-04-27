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
import { Blocks, FileText, GripVertical } from 'lucide-react';

import { getModule } from '@modules-fm/modules/registry';
import { cn } from '@modules-fm/ui/lib/utils';

import { useBuilder } from './builder-context';
import type { BuilderBlock } from './builder-types';

/**
 * Page-outline tab: a compact vertical list of every block on the
 * current page. For dense pages this is faster than scrolling the
 * canvas — click to select, drag by the row handle to reorder.
 *
 * Shares reducer state with the canvas via `useBuilder()` — selecting
 * or reordering here shows up in the canvas immediately. The
 * `DndContext` is separate from the canvas's (they're siblings under
 * `<Builder>`), which is exactly what dnd-kit expects when two
 * independent sortable lists coexist.
 */
export function PageOutline() {
  const { state, selectBlock, reorderBlocks } = useBuilder();

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
  );

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = state.blocks.findIndex((b) => b.id === active.id);
    const newIdx = state.blocks.findIndex((b) => b.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;
    const next = arrayMove(state.blocks, oldIdx, newIdx);
    reorderBlocks(next.map((b) => b.id));
  };

  if (state.blocks.length === 0) {
    return (
      <div className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
        <FileText className="size-6 opacity-40" />
        <p className="text-xs">
          This page has no blocks yet. Add one from the Blocks tab.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-2">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
      >
        <SortableContext
          items={state.blocks.map((b) => b.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="flex flex-col gap-1">
            {state.blocks.map((block) => (
              <OutlineRow
                key={block.id}
                block={block}
                isSelected={state.selectedBlockId === block.id}
                onSelect={() => selectBlock(block.id)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}

function OutlineRow({
  block,
  isSelected,
  onSelect,
}: {
  block: BuilderBlock;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: block.id });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  const mod = getModule(block.moduleSlug);
  const def = mod?.blocks?.[block.blockSlug];
  const blockName = def?.name ?? block.blockSlug;
  // A rough preview string for the outline row. Postgres JSONB
  // canonicalises key order alphabetically, so plain `Object.values`
  // iteration tends to surface short enum-like values first (e.g.
  // `align: "center"`). Prefer named title-like keys, then longer
  // strings, then nothing.
  const preview = (() => {
    const priority = [
      'headline',
      'title',
      'heading',
      'name',
      'subtitle',
      'caption',
      'label',
    ];
    for (const key of priority) {
      const v = block.config[key];
      if (typeof v === 'string' && v.trim().length > 0) {
        return v.length > 40 ? `${v.slice(0, 40)}…` : v;
      }
    }
    for (const v of Object.values(block.config)) {
      if (typeof v === 'string' && v.trim().length > 8) {
        return v.length > 40 ? `${v.slice(0, 40)}…` : v;
      }
    }
    return null;
  })();

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      className={cn(
        'group flex cursor-pointer items-center gap-2 rounded-md border px-2 py-1.5 text-left transition-colors',
        isSelected
          ? 'border-primary/40 bg-primary/10'
          : 'border-transparent hover:bg-accent/60',
        isDragging && 'opacity-50',
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
        className="cursor-grab text-muted-foreground/70 hover:text-foreground active:cursor-grabbing"
        title="Drag to reorder"
        aria-label="Drag handle"
      >
        <GripVertical className="size-3.5" />
      </button>
      <Blocks className="text-muted-foreground size-3.5 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{blockName}</span>
        {preview ? (
          <span className="text-muted-foreground truncate text-xs">
            {preview}
          </span>
        ) : null}
      </span>
    </div>
  );
}
