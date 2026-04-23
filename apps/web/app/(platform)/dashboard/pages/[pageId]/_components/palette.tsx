'use client';

import { useMemo, useState, useTransition } from 'react';
import { Blocks, GripVertical, Search } from 'lucide-react';

import { getModule } from '@modules-fm/modules/registry';
import { Input } from '@modules-fm/ui/components/input';
import { cn } from '@modules-fm/ui/lib/utils';

import { enableModule } from '../../../(shell)/modules/_actions';
import { useBuilder } from './builder-context';
import type { PaletteEntry } from './builder-types';

/**
 * Left pane per mockup 2. Grouped-by-module, searchable. Click a block
 * to append it to the canvas; disabled modules show their blocks (for
 * discovery) with an inline Enable action in the module header.
 */
export function Palette({ palette }: { palette: PaletteEntry[] }) {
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
    <aside className="border-border bg-card flex w-[280px] shrink-0 flex-col border-r">
      <div className="border-border/60 flex items-center gap-2 border-b px-3 py-2.5">
        <p className="text-muted-foreground font-mono text-[10px] tracking-[0.2em] uppercase">
          Blocks
        </p>
      </div>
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

      <div className="flex-1 overflow-y-auto p-2">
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
    </aside>
  );
}
