'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Copy, GripVertical, MoreHorizontal, Trash2 } from 'lucide-react';

import type { ResolvedTenant } from '@modules-fm/orpc';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@modules-fm/ui/components/dropdown-menu';
import { getModule } from '@modules-fm/modules/registry';
import { cn } from '@modules-fm/ui/lib/utils';

import { useBuilder } from './builder-context';
import type { BuilderBlock } from './builder-types';

/**
 * One block card on the canvas.
 *
 * - Renders the block's `Render` component live (so the canvas shows
 *   what the public site will). Hero's Render is synchronous and
 *   client-safe; async-Render blocks can't preview in the builder
 *   until `ClientRender` ships (documented in plan §5).
 * - Shows a floating toolbar attached to the top-left edge when
 *   selected: drag handle · module-slug pill · duplicate · delete ·
 *   overflow (Move up / Move down).
 * - Clicking the card body selects it; the toolbar controls bubble-
 *   stop so they don't re-select.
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
}: {
  block: BuilderBlock;
  tenant: ResolvedTenant;
  isSelected: boolean;
  isFirst: boolean;
  isLast: boolean;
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
      onClick={() => selectBlock(block.id)}
      className={cn(
        'group relative cursor-pointer select-none',
        isDragging && 'opacity-50',
      )}
    >
      {isSelected ? (
        <div
          className="absolute bottom-full left-0 z-10 mb-1 flex items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bg-primary/15 text-primary border-primary/30 inline-flex items-center gap-1 rounded-md border px-1.5 py-1">
            <button
              type="button"
              {...attributes}
              {...listeners}
              className="cursor-grab active:cursor-grabbing"
              title="Drag to reorder"
              aria-label="Drag handle"
            >
              <GripVertical className="size-3" />
            </button>
            <span className="font-mono text-[10px] tracking-[0.15em] uppercase">
              {block.moduleSlug}
            </span>
          </div>
          <div className="bg-card border-border inline-flex items-center gap-0.5 rounded-md border p-0.5">
            <button
              type="button"
              onClick={() => void duplicateBlock(block.id)}
              className="hover:bg-accent/60 rounded-sm p-1"
              title="Duplicate block"
              aria-label="Duplicate block"
            >
              <Copy className="size-3" />
            </button>
            <button
              type="button"
              onClick={() => void removeBlock(block.id)}
              className="hover:bg-destructive/10 hover:text-destructive rounded-sm p-1"
              title="Delete block"
              aria-label="Delete block"
            >
              <Trash2 className="size-3" />
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="hover:bg-accent/60 rounded-sm p-1"
                  title="More actions"
                >
                  <MoreHorizontal className="size-3" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuItem
                  disabled={isFirst}
                  onClick={() => moveBlock(block.id, 'up')}
                >
                  Move up
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={isLast}
                  onClick={() => moveBlock(block.id, 'down')}
                >
                  Move down
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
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
          <def.Render
            config={def.schema.parse(block.config)}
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
