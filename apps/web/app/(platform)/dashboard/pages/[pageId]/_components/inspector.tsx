'use client';

import { MousePointerSquareDashed, Trash2 } from 'lucide-react';

import { EditorOrpcProvider } from '@modules-fm/module-kit/editor-context';
import { getModule } from '@modules-fm/modules/registry';

import { client as orpcClient } from '../../../../../orpc';

import { useBuilder } from './builder-context';
import { safeParseBlockConfig } from './parse-config';

/**
 * Right pane per mockup 2. Selection-driven:
 *   - No selection → muted hint.
 *   - Selected → render the block's `Editor` component, threaded with
 *     the builder's config state + a debounced `onChange`.
 *
 * The Editor shape is the block's own — this file doesn't prescribe
 * fields. For hero today that means headline / subtitle / alignment
 * as they ship in the module. Future hero-editor polish (image
 * picker, CTA, segmented-control alignment) is out of slice E scope.
 */
export function Inspector() {
  const { state, selectBlock, updateBlockConfig, removeBlock } = useBuilder();
  const selectedId = state.selectedBlockId;
  const block = selectedId
    ? state.blocks.find((b) => b.id === selectedId)
    : null;

  if (!block) {
    return (
      <aside className="border-border bg-card flex h-full w-full shrink-0 flex-col md:w-[360px] md:border-l">
        <div className="border-border/60 flex h-[42px] shrink-0 items-center px-3">
          <p className="text-muted-foreground font-mono text-[10px] tracking-[0.2em] uppercase">
            Inspector
          </p>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
          <MousePointerSquareDashed className="text-muted-foreground/40 size-8" />
          <p className="text-muted-foreground text-sm">
            Select a block to edit its properties.
          </p>
        </div>
      </aside>
    );
  }

  const mod = getModule(block.moduleSlug);
  const def = mod?.blocks?.[block.blockSlug];

  return (
    <aside className="border-border bg-card flex w-full min-h-0 flex-1 flex-col md:w-[360px] md:flex-none md:border-l">
      <div className="border-border/60 flex h-[42px] shrink-0 items-center justify-between gap-2 border-b px-3">
        <div className="inline-flex items-center gap-2">
          <span className="bg-primary/15 text-primary border-primary/30 inline-flex items-center rounded border px-1 py-0.5 font-mono text-[10px] tracking-[0.15em] uppercase">
            {block.moduleSlug}
          </span>
          <span className="text-sm font-medium">{def?.name ?? 'Block'}</span>
        </div>
        <button
          type="button"
          onClick={() => {
            void removeBlock(block.id);
            selectBlock(null);
          }}
          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive rounded-md p-1"
          title="Delete block"
          aria-label="Delete block"
        >
          <Trash2 className="size-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {def ? (
          <EditorOrpcProvider client={orpcClient}>
            <def.Editor
              config={safeParseBlockConfig(def.schema, block.config)}
              onChange={(next) =>
                updateBlockConfig(block.id, next as Record<string, unknown>)
              }
            />
          </EditorOrpcProvider>
        ) : (
          <p className="text-muted-foreground p-4 text-sm">
            This block&apos;s module isn&apos;t available in the current
            deploy. Re-enable it to edit.
          </p>
        )}
      </div>
    </aside>
  );
}
