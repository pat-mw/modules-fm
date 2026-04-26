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
import { cn } from '@modules-fm/ui/lib/utils';

import { BlockCard } from './block-card';
import { useBuilder } from './builder-context';
import { PageStatusPill } from '../../../(shell)/pages/_components/status-pill';
import type { TenantHostInfo, ThemePreviewAssets } from './builder-types';

/**
 * Centre pane per mockup 2. A compact header strip (inline with the
 * palette's tab bar and the inspector's block-info strip) + a scrollable
 * canvas below. Clicking blank space in the canvas clears selection;
 * clicking a block selects it (BlockCard's own onClick bubbles through
 * the selectBlock(null) handler because it dispatches its selection
 * before the bubble reaches the outer container).
 *
 * Drag-reorder uses @dnd-kit. `PointerSensor` with an 8px activation
 * distance prevents accidental drags on single clicks that should just
 * select a block.
 */
export function Canvas({
  host,
  tenant,
  themePreview,
  onConfigureBlock,
}: {
  host: TenantHostInfo;
  tenant: ResolvedTenant;
  themePreview: ThemePreviewAssets;
  /**
   * Mobile-only: when provided, BlockCard renders an explicit
   * "Edit" button in its toolbar that opens the inspector drawer
   * for the selected block. Desktop leaves it undefined — the
   * inspector pane is always visible there.
   */
  onConfigureBlock?: (blockId: string) => void;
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
    <main className="flex flex-1 flex-col overflow-hidden">
      <header className="border-border/60 bg-background flex h-[42px] shrink-0 items-center justify-between gap-3 border-b px-4">
        <div className="inline-flex items-center gap-2 overflow-hidden">
          <span className="text-muted-foreground font-mono text-[10px] tracking-[0.2em] uppercase">
            {host.primaryHost.toUpperCase()} /
          </span>
          <span className="truncate text-sm font-medium">
            {state.page.title}
          </span>
        </div>
        <PageStatusPill status={state.page.status} />
      </header>

      {themePreview.css ? (
        <style dangerouslySetInnerHTML={{ __html: themePreview.css }} />
      ) : null}
      {themePreview.fontsHref ? (
        <link rel="stylesheet" href={themePreview.fontsHref} />
      ) : null}
      <div
        data-theme-preview=""
        className={cn(
          'bg-background text-foreground flex-1 overflow-y-auto',
          themePreview.isDark && 'dark',
        )}
        onClick={() => selectBlock(null)}
      >
        <div
          className="mx-auto w-full max-w-4xl px-6 py-8"
          onClick={(e) => e.stopPropagation()}
        >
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
                      onConfigure={onConfigureBlock}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </div>
      </div>
    </main>
  );
}
