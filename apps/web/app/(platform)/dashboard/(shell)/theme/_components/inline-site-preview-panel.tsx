'use client';

/**
 * Inline site preview. Renders the artist's actual blocks directly
 * inside the dashboard origin under a `data-theme-preview` scope
 * with the in-progress theme CSS vars applied. Same render path as
 * the page-builder preview canvas, with the addition of a theme
 * scope wrapper.
 *
 * Why inline (not iframe):
 *   - State flows through React props. Edits to `theme` / `mode`
 *     re-render synchronously — no postMessage, no race
 *     conditions, no cross-origin tricks.
 *   - Fonts work because `useFontsPreviewLink` (mounted by
 *     `<FontPickerCard>`) injects `<link>` tags into the
 *     dashboard's own `document.head`. The inline blocks pick
 *     them up via `var(--font-sans)` / `var(--font-display)` on
 *     the scope wrapper.
 *   - `.dark` toggles on the wrapper just like the existing
 *     `<ComponentsPreviewPanel>`.
 *
 * Page-data loading: the default page's blocks come from the
 * server loader at `theme/page.tsx`. Switching to a different
 * page fires a one-shot oRPC call and caches the result.
 */

import { ChevronDown, ExternalLink } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@modules-fm/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@modules-fm/ui/components/dropdown-menu';
import { Label } from '@modules-fm/ui/components/label';
import { cn } from '@modules-fm/ui/lib/utils';

import type { ResolvedTenant } from '@modules-fm/orpc';
import {
  SHADCN_DEFAULTS,
  serializeThemeToCss,
  type SerializableTheme,
} from '@modules-fm/tenant/theme';

import { client } from '../../../../../orpc';
import { BlockListRenderer } from '../../../../../../lib/block-rendering/block-list-renderer';
import type {
  BuilderBlock,
  PageMeta,
} from '../../../pages/[pageId]/_components/builder-types';

import type { Mode } from './mode-switcher';

const SCOPE = '[data-theme-preview]';

export type PreviewPage = {
  id: string;
  slug: string;
  title: string;
};

export type PreviewPageData = {
  page: PageMeta;
  blocks: BuilderBlock[];
};

export function InlineSitePreviewPanel({
  pages,
  defaultPageId,
  defaultPageData,
  tenant,
  theme,
  mode,
  liveUrl,
}: {
  pages: PreviewPage[];
  defaultPageId: string;
  defaultPageData: PreviewPageData;
  tenant: ResolvedTenant;
  theme: SerializableTheme;
  mode: Mode;
  /** Saved-theme tenant URL the "Open live" link points at — no preview gating. */
  liveUrl: string;
}) {
  const [activePageId, setActivePageId] = useState<string>(defaultPageId);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Cache of fetched page data, keyed by pageId. Seeded with the
  // server-provided default so toggling away and back is free.
  const cacheRef = useRef<Record<string, PreviewPageData>>({
    [defaultPageId]: defaultPageData,
  });
  const [, setCacheTick] = useState(0);

  // Fetch page + blocks for the active page if not in cache yet.
  // Fires once per uncached pageId. Cached entries return synchronously.
  useEffect(() => {
    if (cacheRef.current[activePageId]) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const [page, blocks] = await Promise.all([
          client.pages.getById({ pageId: activePageId }),
          client.pageBlocks.listForPage({ pageId: activePageId }),
        ]);
        if (cancelled) return;
        const meta: PageMeta = {
          id: page.id,
          slug: page.slug,
          title: page.title,
          status: page.status,
          publishedAt: page.publishedAt
            ? new Date(page.publishedAt).toISOString()
            : null,
          updatedAt: new Date(page.updatedAt).toISOString(),
        };
        const sortedBlocks: BuilderBlock[] = blocks
          .map((b) => ({
            id: b.id,
            pageId: b.pageId,
            moduleSlug: b.moduleSlug,
            blockSlug: b.blockSlug,
            moduleVersion: b.moduleVersion,
            position: b.position,
            config: b.config as Record<string, unknown>,
          }))
          .sort((a, b) => a.position - b.position);
        cacheRef.current[activePageId] = { page: meta, blocks: sortedBlocks };
        setCacheTick((n) => n + 1);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Failed to load page preview',
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activePageId]);

  // Compute the preview CSS for the active mode. Layer
  // `SHADCN_DEFAULTS[mode]` UNDER user edits so the override is
  // authoritative for every shadcn variable inside the scope —
  // otherwise vars the artist hasn't customised would fall through
  // to the dashboard's own `:root` defaults (which are light-mode
  // shadcn defaults), defeating the dark-mode toggle for unset
  // vars.
  //
  // Critical scope difference from the old iframe path: emit
  // under `[data-theme-preview]` (not `:root`). The override is
  // scoped to this preview surface only — dashboard chrome is
  // unaffected.
  const css = useMemo(() => {
    const fullVars = {
      ...SHADCN_DEFAULTS[mode],
      ...((theme?.vars?.[mode] ?? {}) as Record<string, string>),
    };
    return serializeThemeToCss(
      { vars: { [mode]: fullVars } },
      {
        scope: SCOPE,
        mode: mode === 'dark' ? 'dark-as-root' : 'light-only',
      },
    );
  }, [theme, mode]);

  const onPickPage = useCallback((id: string) => {
    setActivePageId(id);
  }, []);

  const currentPageData = cacheRef.current[activePageId];
  const currentPageTitle =
    pages.find((p) => p.id === activePageId)?.title ?? '…';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Label className="text-muted-foreground text-xs">Page</Label>
          {pages.length > 1 ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1.5"
                >
                  <span className="max-w-[14rem] truncate">
                    {currentPageTitle}
                  </span>
                  <ChevronDown className="size-3.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-64" align="start">
                {pages.map((p) => (
                  <DropdownMenuItem
                    key={p.id}
                    onSelect={() => onPickPage(p.id)}
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate">{p.title}</span>
                      <span className="text-muted-foreground truncate text-[11px]">
                        /{p.slug === 'home' ? '' : p.slug}
                      </span>
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <span className="text-xs font-medium">{currentPageTitle}</span>
          )}
        </div>
        <a
          href={liveUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs"
          title="Open this page in a new tab (saved theme only)"
        >
          Open live
          <ExternalLink className="size-3" />
        </a>
      </div>

      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div
        data-theme-preview=""
        className={cn(
          'bg-background text-foreground overflow-hidden rounded-lg border',
          mode === 'dark' && 'dark',
        )}
      >
        <div className="h-[48rem] overflow-y-auto">
          {error ? (
            <PreviewMessage>
              <span className="text-destructive">{error}</span>
            </PreviewMessage>
          ) : !currentPageData ? (
            <PreviewMessage>
              {loading ? 'Loading preview…' : 'No preview yet.'}
            </PreviewMessage>
          ) : currentPageData.blocks.length === 0 ? (
            <PreviewMessage>
              <span>
                <span className="text-muted-foreground">
                  This page has no blocks yet.{' '}
                </span>
                <a
                  className="underline underline-offset-2"
                  href={`/dashboard/pages/${activePageId}`}
                >
                  Open the page builder
                </a>
                <span className="text-muted-foreground"> to add some.</span>
              </span>
            </PreviewMessage>
          ) : (
            <BlockListRenderer
              blocks={currentPageData.blocks}
              tenant={tenant}
              logTag="theme-preview"
            />
          )}
        </div>
      </div>
    </div>
  );
}

function PreviewMessage({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-muted-foreground flex h-full items-center justify-center p-8 text-center text-sm">
      {children}
    </div>
  );
}
