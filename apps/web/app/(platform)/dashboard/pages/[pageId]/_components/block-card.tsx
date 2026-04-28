'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  GripVertical,
  Pencil,
  Trash2,
} from 'lucide-react';

import type { ResolvedTenant } from '@modules-fm/orpc';
import { getModule } from '@modules-fm/modules/registry';
import { cn } from '@modules-fm/ui/lib/utils';

import { BlockRenderWithData } from '../../../../../../lib/block-rendering/block-render-with-data';
import { useBuilder } from './builder-context';
import type { BuilderBlock } from './builder-types';
import { safeParseBlockConfig } from './parse-config';

/**
 * One block card on the canvas.
 *
 * - Renders the block's `Render` component live (so the canvas shows
 *   what the public site will). Hero's Render is synchronous and
 *   client-safe; async-Render blocks can't preview in the builder
 *   until `ClientRender` ships (documented in plan §5).
 * - Shows a floating toolbar attached to the top-left edge when
 *   selected: drag handle · module-slug pill · move up · move down ·
 *   duplicate · delete · (mobile only) configure → opens inspector.
 * - Clicking the card body selects it; selection is just a highlight,
 *   no automatic drawer open. The mobile inspector opens via the
 *   explicit configure button.
 * - Shows a fallback tile when the block's module or block def is
 *   missing from the registry (shouldn't happen in prod, but a
 *   recently-removed module leaves rows behind).
 */
export function BlockCard({
  block,
  tenant,
  isSelected,
  isFirst,
  isLast,
  onConfigure,
}: {
  block: BuilderBlock;
  tenant: ResolvedTenant;
  isSelected: boolean;
  isFirst: boolean;
  isLast: boolean;
  /**
   * When provided (mobile shell), shows a Configure button on the
   * toolbar that opens the inspector drawer for this block. Desktop
   * leaves it undefined — the inspector is always visible there.
   */
  onConfigure?: (blockId: string) => void;
}) {
  const {
    selectBlock,
    duplicateBlock,
    removeBlock,
    moveBlock,
  } = useBuilder();

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: block.id });

  // `CSS.Translate.toString` (not `CSS.Transform.toString`) — the
  // latter emits scaleX/scaleY alongside translate3d, which squashes a
  // card whose reorder target has a different rendered height than
  // itself. Blocks on the canvas vary wildly in height (a hero is a lot
  // taller than a link stack) so scale-driven resizing looks broken.
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  const mod = getModule(block.moduleSlug);
  const def = mod?.blocks?.[block.blockSlug];

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={() => {
        // Mobile: a second tap on an already-selected block opens the
        // inspector drawer. First tap just selects (highlight + toolbar).
        // Desktop never passes `onConfigure`, so the inspector pane —
        // which is always visible there — handles this implicitly.
        if (isSelected && onConfigure) {
          onConfigure(block.id);
        } else {
          selectBlock(block.id);
        }
      }}
      className={cn(
        'group relative cursor-pointer select-none',
        isDragging && 'opacity-50',
      )}
    >
      {isSelected ? (
        <div
          className={cn(
            'z-10 flex flex-wrap items-center gap-1',
            // Mobile: sticky at top of the canvas scroll area so the
            // toolbar stays reachable while scrolling tall blocks (the
            // hero is ~600px on mobile). Sits inside the card's flow at
            // the top, taking ~44px of vertical space when selected.
            'sticky top-2 mb-2',
            // Desktop: float above the card, no flow-height impact —
            // hover-and-toolbar-shows pattern stays the same.
            'md:absolute md:top-auto md:bottom-full md:left-0 md:mb-1',
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bg-card border-border inline-flex items-center rounded-md border p-0.5 md:bg-primary/15 md:text-primary md:border-primary/30 md:gap-1 md:px-1.5 md:py-1">
            <button
              type="button"
              {...attributes}
              {...listeners}
              className="inline-flex size-9 cursor-grab touch-none items-center justify-center active:cursor-grabbing md:size-auto"
              title="Drag to reorder"
              aria-label="Drag handle"
            >
              <GripVertical className="size-4 md:size-3" />
            </button>
            <span className="hidden pr-0 font-mono text-[10px] tracking-[0.15em] uppercase md:inline">
              {block.moduleSlug}
            </span>
          </div>
          <div className="bg-card border-border inline-flex items-center gap-0.5 rounded-md border p-0.5">
            <button
              type="button"
              onClick={() => moveBlock(block.id, 'up')}
              disabled={isFirst}
              className="inline-flex size-9 items-center justify-center rounded-sm hover:bg-accent/60 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent md:size-auto md:p-1"
              title="Move up"
              aria-label="Move block up"
            >
              <ChevronUp className="size-4 md:size-3" />
            </button>
            <button
              type="button"
              onClick={() => moveBlock(block.id, 'down')}
              disabled={isLast}
              className="inline-flex size-9 items-center justify-center rounded-sm hover:bg-accent/60 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent md:size-auto md:p-1"
              title="Move down"
              aria-label="Move block down"
            >
              <ChevronDown className="size-4 md:size-3" />
            </button>
            <button
              type="button"
              onClick={() => void duplicateBlock(block.id)}
              className="inline-flex size-9 items-center justify-center rounded-sm hover:bg-accent/60 md:size-auto md:p-1"
              title="Duplicate block"
              aria-label="Duplicate block"
            >
              <Copy className="size-4 md:size-3" />
            </button>
            <button
              type="button"
              onClick={() => void removeBlock(block.id)}
              className="inline-flex size-9 items-center justify-center rounded-sm hover:bg-destructive/10 hover:text-destructive md:size-auto md:p-1"
              title="Delete block"
              aria-label="Delete block"
            >
              <Trash2 className="size-4 md:size-3" />
            </button>
            {onConfigure ? (
              <button
                type="button"
                onClick={() => onConfigure(block.id)}
                className="bg-primary text-primary-foreground hover:bg-primary/90 ml-0.5 inline-flex h-9 items-center gap-1 rounded-sm px-3 text-xs font-medium"
                title="Configure block"
                aria-label="Configure block"
              >
                <Pencil className="size-4" />
                Edit
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div
        className={cn(
          'rounded-lg transition-all',
          isSelected
            ? 'ring-primary ring-2 ring-offset-2 ring-offset-background'
            : 'hover:ring-border hover:ring-1',
        )}
      >
        {def ? (
          <BlockRenderWithData
            def={def}
            config={safeParseBlockConfig(def.schema, block.config)}
            tenant={tenant}
          />
        ) : (
          <div className="bg-muted text-muted-foreground rounded-lg p-6 text-sm">
            <span className="font-mono">
              {block.moduleSlug}/{block.blockSlug}
            </span>{' '}
            — block type not available in this deploy. The row is kept
            so re-enabling the module restores it.
          </div>
        )}
      </div>
    </div>
  );
}
