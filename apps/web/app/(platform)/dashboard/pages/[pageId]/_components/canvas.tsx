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
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { FileText } from 'lucide-react';

import type { ResolvedTenant } from '@modules-fm/orpc';

import { BlockCard } from './block-card';
import { useBuilder } from './builder-context';
import { PageStatusPill } from '../../../(shell)/pages/_components/status-pill';
import type { TenantHostInfo } from './builder-types';

/**
 * Centre pane per mockup 2. A scrollable canvas that:
 *   - renders a header strip with the tenant host + page title + pill,
 *   - renders each block via its `Render` component inside a sortable
 *     `<BlockCard />`,
 *   - clears the selection when the artist clicks the blank canvas
 *     (not on a card).
 *
 * Drag-reorder uses @dnd-kit. `PointerSensor` with an 8px activation
 * distance prevents accidental drags on single clicks that should just
 * select a block.
 */
export function Canvas({
  host,
  tenant,
}: {
  host: TenantHostInfo;
  tenant: ResolvedTenant;
}) {
  const { state, reorderBlocks, selectBlock } = useBuilder();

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

  return (
    <main
      className="bg-background flex-1 overflow-y-auto"
      onClick={() => selectBlock(null)}
    >
      <div
        className="mx-auto w-full max-w-4xl space-y-6 px-6 py-8"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-muted-foreground font-mono text-[10px] tracking-[0.2em] uppercase">
              {host.primaryHost.toUpperCase()} /
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">
              {state.page.title}
            </h1>
          </div>
          <PageStatusPill status={state.page.status} />
        </header>

        {state.blocks.length === 0 ? (
          <div className="border-border/60 bg-card/40 rounded-lg border border-dashed p-12 text-center">
            <FileText className="text-muted-foreground/60 mx-auto size-10" />
            <p className="mt-3 font-medium">This page has no blocks yet</p>
            <p className="text-muted-foreground mt-1 text-sm">
              Click a block in the palette to add it.
            </p>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onDragEnd}
          >
            <SortableContext
              items={state.blocks.map((b) => b.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="flex flex-col gap-8">
                {state.blocks.map((block, i) => (
                  <BlockCard
                    key={block.id}
                    block={block}
                    tenant={tenant}
                    isSelected={state.selectedBlockId === block.id}
                    isFirst={i === 0}
                    isLast={i === state.blocks.length - 1}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>
    </main>
  );
}
