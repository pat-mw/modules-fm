'use client';

import { useMemo, useState, useTransition } from 'react';
import { Blocks, GripVertical, Search } from 'lucide-react';

import { getModule } from '@modules-fm/modules/registry';
import { cn } from '@modules-fm/ui/lib/utils';

import { enableModule } from '../../../(shell)/modules/_actions';
import { useBuilder } from './builder-context';
import { PageOutline } from './page-outline';
import type { PaletteEntry } from './builder-types';

type Tab = 'blocks' | 'page';

/**
 * Left pane. Two tabs:
 *   - Blocks — grouped-by-module catalog of addable blocks, search
 *     + inline Enable on disabled modules.
 *   - Page — vertical reorderable outline of the current page's
 *     blocks. Faster than scrolling the canvas for dense pages;
 *     selection + reorder share reducer state with the canvas.
 */
export function Palette({
  palette,
  onBlockAdded,
}: {
  palette: PaletteEntry[];
  /**
   * Mobile-only: fires after a block is successfully added from the
   * Blocks tab. The mobile shell uses this to close the palette
   * drawer and open the inspector drawer so the user can immediately
   * edit the new block. Desktop leaves it undefined.
   */
  onBlockAdded?: () => void;
}) {
  const [tab, setTab] = useState<Tab>('blocks');

  return (
    <aside className="border-border bg-card flex w-full min-h-0 flex-1 flex-col md:w-[280px] md:flex-none md:border-r">
      <div className="border-border/60 flex h-[42px] shrink-0 border-b">
        <TabButton
          active={tab === 'blocks'}
          onClick={() => setTab('blocks')}
        >
          Blocks
        </TabButton>
        <TabButton active={tab === 'page'} onClick={() => setTab('page')}>
          Page
        </TabButton>
      </div>
      {tab === 'blocks' ? (
        <BlocksTab palette={palette} onBlockAdded={onBlockAdded} />
      ) : (
        <PageOutline />
      )}
    </aside>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex h-full flex-1 items-center justify-center px-3 text-center font-mono text-[10px] tracking-[0.2em] uppercase transition-colors',
        active
          ? 'text-foreground border-foreground border-b-2'
          : 'text-muted-foreground hover:text-foreground border-b-2 border-transparent',
      )}
    >
      {children}
    </button>
  );
}

function BlocksTab({
  palette,
  onBlockAdded,
}: {
  palette: PaletteEntry[];
  onBlockAdded?: () => void;
}) {
  const { state, setPaletteSearch, addBlock } = useBuilder();
  const [adding, startAdding] = useTransition();
  const [enabling, startEnabling] = useTransition();
  const [pendingEnable, setPendingEnable] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = state.paletteSearch.trim().toLowerCase();
    if (!q) return palette;
    return palette
      .map((entry) => {
        const moduleHit =
          entry.moduleName.toLowerCase().includes(q) ||
          entry.moduleCategory.toLowerCase().includes(q);
        const blocks = moduleHit
          ? entry.blocks
          : entry.blocks.filter((b) => b.name.toLowerCase().includes(q));
        return blocks.length > 0 || moduleHit
          ? { ...entry, blocks: moduleHit ? entry.blocks : blocks }
          : null;
      })
      .filter((e): e is PaletteEntry => e !== null);
  }, [palette, state.paletteSearch]);

  const onAdd = (moduleSlug: string, blockSlug: string) => {
    const mod = getModule(moduleSlug);
    if (!mod) return;
    const def = mod.blocks[blockSlug];
    if (!def) return;
    startAdding(async () => {
      await addBlock({
        moduleSlug,
        blockSlug,
        config: def.default as Record<string, unknown>,
      });
      onBlockAdded?.();
    });
  };

  const onEnable = (moduleSlug: string) => {
    setPendingEnable(moduleSlug);
    startEnabling(async () => {
      try {
        await enableModule(moduleSlug);
      } finally {
        setPendingEnable(null);
      }
    });
  };

  return (
    <>
      <div className="border-border/60 border-b p-2">
        <div className="bg-background flex items-center gap-2 rounded-md border px-2 py-1">
          <Search className="text-muted-foreground size-3.5" />
          <input
            type="search"
            placeholder="Search blocks"
            value={state.paletteSearch}
            onChange={(e) => setPaletteSearch(e.target.value)}
            className="placeholder:text-muted-foreground flex-1 bg-transparent text-sm outline-none"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {filtered.length === 0 ? (
          <p className="text-muted-foreground px-2 py-4 text-xs">
            No blocks match &quot;{state.paletteSearch}&quot;.
          </p>
        ) : (
          filtered.map((entry) => (
            <div key={entry.moduleSlug} className="mb-3">
              <div className="flex items-center justify-between gap-2 px-2 py-1">
                <div className="inline-flex items-center gap-1.5">
                  <Blocks className="text-muted-foreground size-3.5" />
                  <span
                    className={cn(
                      'text-sm font-medium',
                      !entry.moduleEnabled && 'text-muted-foreground',
                    )}
                  >
                    {entry.moduleName}
                  </span>
                </div>
                {!entry.moduleEnabled ? (
                  <button
                    type="button"
                    onClick={() => onEnable(entry.moduleSlug)}
                    disabled={enabling && pendingEnable === entry.moduleSlug}
                    className="text-primary hover:text-primary/80 text-xs font-medium"
                  >
                    {enabling && pendingEnable === entry.moduleSlug
                      ? 'Enabling…'
                      : 'Enable'}
                  </button>
                ) : null}
              </div>
              <div className="flex flex-col gap-1">
                {entry.blocks.map((block) => {
                  const disabled = !entry.moduleEnabled;
                  return (
                    <button
                      key={block.blockSlug}
                      type="button"
                      disabled={disabled || adding}
                      onClick={() => onAdd(entry.moduleSlug, block.blockSlug)}
                      className={cn(
                        'hover:bg-accent/60 focus-visible:bg-accent/60 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors',
                        disabled &&
                          'cursor-not-allowed opacity-50 hover:bg-transparent',
                      )}
                      title={
                        disabled
                          ? `Enable ${entry.moduleName} to use this block`
                          : `Add ${block.name} to the page`
                      }
                    >
                      <GripVertical className="text-muted-foreground/50 size-3" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm">{block.name}</span>
                        <span className="text-muted-foreground truncate text-xs">
                          {block.subtitle}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </>
  );
}
