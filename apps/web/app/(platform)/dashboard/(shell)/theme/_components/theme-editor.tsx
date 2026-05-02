'use client';

/**
 * Top-level theme editor. Orchestrates:
 *   - in-progress `TenantTheme` state, sourced from a local-first
 *     TanStack DB collection (`themeDraftCollection`) backed by
 *     localStorage. The artist's edits land here first; the server
 *     is only touched on explicit Save.
 *   - active light / dark mode — derived from `draft.defaultMode`
 *     so toggling Light/Dark dirties the row, and Save persists the
 *     chosen mode as the published render.
 *   - explicit Save / Discard via a floating dirty banner.
 *   - `beforeunload` warning when the draft is dirty.
 *
 * Save model (update_11; updated update_12):
 *   - Edits flow through `mutateDraft()` → `themeDraftCollection.update`.
 *     `isDirty` is recomputed against the synced snapshot on every
 *     mutation (so editing back to the original clears it).
 *   - Save calls the `commitTheme` server action with the current
 *     vars AND `defaultMode`; on success, both `draft` and `synced`
 *     move to the persisted theme and `isDirty` clears.
 *   - Discard reverts `draft` to `synced` without a server round-trip.
 *
 * Write semantics:
 *   - Most vars are mode-specific: edits to `background` in light
 *     mode only touch `vars.light.background`.
 *   - `MODE_SHARED_VARS` (radius, font-sans, font-display) write to
 *     BOTH maps in one call.
 *   - An empty value after trim resets the override for that key.
 *   - `defaultMode` is the editor's mode toggle. Saved value =
 *     what the live tenant site renders.
 *
 * Isolation:
 *   - The local draft is read ONLY by this component and its direct
 *     children (controls panel, font picker, preview panel).
 *     Page builder, modules, settings, and live tenant sites read
 *     theme via `resolveTenant` server-side — they always see the
 *     last-saved state, never the unsaved draft. See
 *     `apps/web/collections/theme-draft.ts` for the full rationale.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Eye } from 'lucide-react';

import type { ResolvedTenant } from '@modules-fm/orpc';
import { extractFontFamilies, googleFontsHref } from '@modules-fm/tenant/fonts';
import {
  MODE_SHARED_VAR_SET,
  type AcceptedVarName,
  type ShadcnVarName,
} from '@modules-fm/tenant/theme';
import { Button } from '@modules-fm/ui/components/button';
import { cn } from '@modules-fm/ui/lib/utils';

import {
  themeDraftCollection,
  themesEqual,
  type ThemeDraftRow,
  type ThemeDraftShape,
} from '../../../../../../collections/theme-draft';

import { commitTheme } from '../_actions';

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@modules-fm/ui/components/tabs';

import { ColorCategoriesPanel } from './color-categories-panel';
import { ComponentsPreviewPanel } from './components-preview-panel';
import { DirtyBanner, type SaveState } from './dirty-banner';
import { FontPickerCard } from './font-picker-card';
import {
  InlineSitePreviewPanel,
  type PreviewPage,
  type PreviewPageData,
} from './inline-site-preview-panel';
import { ModeSwitcher, type Mode } from './mode-switcher';
import { OtherControlsPanel } from './other-controls-panel';
import { PresetImportCard } from './preset-import-card';
import { PreviewTabs, type PreviewTab } from './preview-tabs';

// In-memory storage map widens to AcceptedVarName so paste imports
// of tweakcn extras (shadow scale, font-serif/mono, tracking,
// spacing) round-trip losslessly. UI controls only edit
// ShadcnVarName names; extras flow through storage and the
// serializer untouched.
type VarMap = Partial<Record<AcceptedVarName, string>>;

export type InitialTheme = {
  vars?: {
    light?: VarMap;
    dark?: VarMap;
  } | null;
  defaultMode?: Mode | null;
  userToggleable?: boolean | null;
};

const SAVED_FLASH_MS = 1600;

function normaliseTheme(theme: InitialTheme | null | undefined): ThemeDraftShape {
  return {
    vars: {
      light: { ...(theme?.vars?.light ?? {}) } as Record<string, string>,
      dark: { ...(theme?.vars?.dark ?? {}) } as Record<string, string>,
    },
    defaultMode: theme?.defaultMode ?? 'light',
    userToggleable: theme?.userToggleable ?? false,
  };
}

export function ThemeEditor({
  tenantId,
  initialTheme,
  pages,
  defaultPageId,
  defaultPageData,
  tenant,
  liveUrl,
}: {
  tenantId: string;
  initialTheme: InitialTheme;
  pages: PreviewPage[];
  /** First published page's id — used to seed the inline preview. */
  defaultPageId: string | null;
  /** Server-loaded blocks for `defaultPageId`. Null when no published pages. */
  defaultPageData: PreviewPageData | null;
  /** Resolved tenant (full RSC shape) — passed to block renderers. */
  tenant: ResolvedTenant;
  /** Tenant URL the "Open live" link points at — saved theme only. */
  liveUrl: string;
}) {
  const [row, setRow] = useState<ThemeDraftRow | undefined>(undefined);
  const [previewTab, setPreviewTab] = useState<PreviewTab>(
    pages.length > 0 && defaultPageId && defaultPageData ? 'live' : 'components',
  );
  const [saveState, setSaveState] = useState<SaveState>({ kind: 'idle' });
  // Mobile (<`md`, <768px) shows one panel at a time. Default to
  // controls; tapping Preview slides the preview in from the right
  // and slides controls off to the left. Above `md:` both panels
  // render side-by-side and the value is ignored.
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);

  // Subscribe to the collection — same pattern as
  // `builder-context.tsx`: plain useState + subscribeChanges, NOT
  // useLiveQuery (which throws during SSR).
  useEffect(() => {
    let cancelled = false;
    const initialServerTheme = normaliseTheme(initialTheme);

    (async () => {
      await themeDraftCollection.preload();
      if (cancelled) return;
      const existing = themeDraftCollection.get(tenantId);
      if (!existing) {
        // Fresh seed — no prior draft for this tenant on this device.
        themeDraftCollection.insert({
          tenantId,
          draft: initialServerTheme,
          synced: initialServerTheme,
          isDirty: false,
        });
      } else if (!themesEqual(existing.synced, initialServerTheme)) {
        // Server moved past our last-known synced state. v1 takes
        // local: keep the user's pending edits and update synced
        // to the new server baseline. The user can Discard to
        // adopt the server theme. A future slice can surface a
        // ConflictPrompt mirroring the page builder's behaviour.
        themeDraftCollection.update(tenantId, (r) => {
          r.synced = initialServerTheme;
          r.isDirty = !themesEqual(r.draft, initialServerTheme);
        });
      }
      setRow(themeDraftCollection.get(tenantId));
    })();

    const sub = themeDraftCollection.subscribeChanges(() => {
      const next = themeDraftCollection.get(tenantId);
      setRow(next);
    });
    return () => {
      cancelled = true;
      sub.unsubscribe();
    };
  }, [tenantId, initialTheme]);

  // Derive the current theme. While the collection is preloading
  // (one or two ticks on first mount), fall back to the server's
  // initial theme so the editor + preview render immediately
  // without a flicker.
  const theme = row?.draft ?? normaliseTheme(initialTheme);
  const isDirty = row?.isDirty ?? false;

  const lightMap = (theme.vars?.light ?? {}) as VarMap;
  const darkMap = (theme.vars?.dark ?? {}) as VarMap;
  const mode: Mode = (theme.defaultMode ?? 'light') as Mode;

  // Inject the Google Fonts <link> for the saved theme into the
  // dashboard document so both preview surfaces (Components panel +
  // Live site) render in the chosen families on first paint —
  // independent of which controls tab is active.
  useFontsPreviewLink({ vars: { light: lightMap, dark: darkMap } });

  /**
   * Atomic mutation helper. Reads the current row from the
   * collection, applies `recipe` to a draft copy, computes the new
   * `isDirty` against `synced`, and writes back. Wrapped in
   * `themeDraftCollection.update` so cross-tab subscribers see the
   * change.
   */
  const mutateDraft = useCallback(
    (recipe: (draft: ThemeDraftShape) => void) => {
      themeDraftCollection.update(tenantId, (r) => {
        recipe(r.draft);
        r.isDirty = !themesEqual(r.draft, r.synced);
      });
    },
    [tenantId],
  );

  const setMode = useCallback(
    (next: Mode) => {
      mutateDraft((draft) => {
        draft.defaultMode = next;
      });
    },
    [mutateDraft],
  );

  const setUserToggleable = useCallback(
    (next: boolean) => {
      mutateDraft((draft) => {
        draft.userToggleable = next;
      });
    },
    [mutateDraft],
  );

  const setVar = useCallback(
    (name: AcceptedVarName, value: string) => {
      const trimmed = value.trim();
      mutateDraft((draft) => {
        draft.vars ??= {};
        const apply = (key: 'light' | 'dark') => {
          draft.vars![key] ??= {};
          if (trimmed.length === 0) {
            delete draft.vars![key]![name];
          } else {
            draft.vars![key]![name] = trimmed;
          }
        };
        // MODE_SHARED_VAR_SET is typed to ShadcnVarName but at
        // runtime accepts any string — narrow check stays correct.
        if (MODE_SHARED_VAR_SET.has(name as ShadcnVarName)) {
          apply('light');
          apply('dark');
        } else {
          apply(mode);
        }
      });
    },
    [mode, mutateDraft],
  );

  const resetVar = useCallback(
    (name: AcceptedVarName) => {
      mutateDraft((draft) => {
        draft.vars ??= {};
        const clear = (key: 'light' | 'dark') => {
          draft.vars![key] ??= {};
          delete draft.vars![key]![name];
        };
        if (MODE_SHARED_VAR_SET.has(name as ShadcnVarName)) {
          clear('light');
          clear('dark');
        } else {
          clear(mode);
        }
      });
    },
    [mode, mutateDraft],
  );

  /**
   * Replace (or merge) draft from a parsed preset. Re-uses the
   * same mutation path — preset import is just a bulk edit.
   */
  const applyPreset = useCallback(
    (incoming: { light?: VarMap; dark?: VarMap }, replace: boolean) => {
      mutateDraft((draft) => {
        if (replace) {
          draft.vars = { light: {}, dark: {} };
        }
        draft.vars ??= {};
        draft.vars.light ??= {};
        draft.vars.dark ??= {};
        for (const [k, v] of Object.entries(incoming.light ?? {})) {
          if (typeof v === 'string') draft.vars.light[k] = v;
        }
        for (const [k, v] of Object.entries(incoming.dark ?? {})) {
          if (typeof v === 'string') draft.vars.dark[k] = v;
        }
      });
    },
    [mutateDraft],
  );

  const save = useCallback(async () => {
    const current = themeDraftCollection.get(tenantId);
    if (!current) return;
    setSaveState({ kind: 'saving' });
    let result;
    try {
      result = await commitTheme({
        vars: {
          light: current.draft.vars?.light ?? {},
          dark: current.draft.vars?.dark ?? {},
        },
        defaultMode: current.draft.defaultMode ?? 'light',
        userToggleable: current.draft.userToggleable ?? false,
      });
    } catch (err) {
      result = {
        ok: false as const,
        error: err instanceof Error ? err.message : 'Unknown error',
      };
    }

    if (!result.ok) {
      setSaveState({ kind: 'error', message: result.error });
      return;
    }

    const synced: ThemeDraftShape = {
      vars: {
        light: result.theme.vars.light,
        dark: result.theme.vars.dark,
      },
      defaultMode: result.theme.defaultMode,
      userToggleable: result.theme.userToggleable,
    };
    themeDraftCollection.update(tenantId, (r) => {
      r.draft = synced;
      r.synced = synced;
      r.isDirty = false;
    });
    setSaveState({ kind: 'saved' });
    // Clear the saved flash after a moment.
    setTimeout(() => {
      setSaveState((prev) => (prev.kind === 'saved' ? { kind: 'idle' } : prev));
    }, SAVED_FLASH_MS);
  }, [tenantId]);

  const discard = useCallback(() => {
    themeDraftCollection.update(tenantId, (r) => {
      r.draft = r.synced;
      r.isDirty = false;
    });
    setSaveState({ kind: 'idle' });
  }, [tenantId]);

  // beforeunload guard: warn before leaving with dirty edits. Same
  // shape as the page builder's guard.
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  // Layout note:
  //
  // Desktop (`md:`+): two columns side-by-side via CSS grid.
  // `grid-rows-[minmax(0,1fr)]` forces the single row to exactly
  // the grid's bounded height so each column scrolls independently
  // (the left controls and the preview each carry their own
  // `overflow-y-auto` containers). Without the explicit row, CSS
  // grid sizes to the *taller* column and pushes both panels
  // through the shell wrapper together.
  //
  // Mobile (<`md`): the dual-column doesn't fold cleanly — both
  // children compete for viewport height. Switch to a slide-over
  // pattern: the container becomes `relative overflow-hidden`,
  // each panel is `absolute inset-0`, and `mobilePreviewOpen`
  // toggles `translate-x` to slide the controls off-screen left
  // and the preview in from the right. `md:`-prefixed utilities
  // unwind the absolute positioning so the grid takes over on
  // desktop.
  //
  // Off-screen panels get `pointer-events-none` + `aria-hidden` so
  // their inputs and tooltip triggers don't capture focus or
  // hover from the visible panel above.
  const offscreenLeft = mobilePreviewOpen
    ? '-translate-x-full'
    : 'translate-x-0';
  const offscreenRight = mobilePreviewOpen
    ? 'translate-x-0'
    : 'translate-x-full';
  return (
    <div className="relative h-full min-h-0 overflow-hidden md:grid md:grid-rows-[minmax(0,1fr)] md:gap-6 md:overflow-visible md:[grid-template-columns:minmax(0,26rem)_minmax(0,1fr)]">
      {/* Left column: title, mode switcher, preset import, and the
          scrollable controls tabs. Everything previously above the
          editor lives here so the right column is preview-only.

          Mobile: absolute-positioned slide-over track, translates
          off-screen left when the preview is open. Desktop:
          unwinds to a normal flex column inside the grid. */}
      <div
        className={cn(
          'absolute inset-0 flex min-h-0 flex-col gap-3 transition-transform duration-300 ease-out',
          'md:relative md:inset-auto md:translate-x-0 md:transition-none',
          offscreenLeft,
          mobilePreviewOpen && 'pointer-events-none md:pointer-events-auto',
        )}
        aria-hidden={mobilePreviewOpen ? 'true' : undefined}
      >
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Theme</h1>
          <p className="text-muted-foreground text-xs">
            Override any shadcn variable. Edits stay on this device until you
            click Save.
          </p>
        </header>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ModeSwitcher mode={mode} onChange={setMode} />
          <div className="flex items-center gap-2">
            <PresetImportCard
              currentLight={lightMap}
              currentDark={darkMap}
              onApply={applyPreset}
            />
            {/* Mobile-only: open the preview slide-over. Hidden at
                `md:`+ where both columns are already visible. */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setMobilePreviewOpen(true)}
              className="gap-1.5 md:hidden"
            >
              <Eye className="size-3.5" />
              Preview
            </Button>
          </div>
        </div>
        <Tabs defaultValue="colors" className="flex min-h-0 flex-1 flex-col">
          <TabsList variant="line" className="w-full justify-start">
            <TabsTrigger value="colors">Colors</TabsTrigger>
            <TabsTrigger value="typography">Typography</TabsTrigger>
            <TabsTrigger value="other">Other</TabsTrigger>
          </TabsList>
          <div className="-mr-2 mt-2 min-h-0 flex-1 overflow-y-auto pr-2">
            <TabsContent value="colors">
              <ColorCategoriesPanel
                mode={mode}
                lightVars={lightMap}
                darkVars={darkMap}
                setVar={setVar}
                resetVar={resetVar}
              />
            </TabsContent>
            <TabsContent value="typography">
              <FontPickerCard
                lightVars={lightMap}
                darkVars={darkMap}
                setVar={setVar}
                resetVar={resetVar}
              />
            </TabsContent>
            <TabsContent value="other">
              <OtherControlsPanel
                lightVars={lightMap}
                setVar={setVar}
                resetVar={resetVar}
                userToggleable={theme.userToggleable ?? false}
                setUserToggleable={setUserToggleable}
              />
            </TabsContent>
          </div>
        </Tabs>
      </div>

      {/* Right column: preview tabs + the preview itself.

          Mobile: starts off-screen right; slides in when
          `mobilePreviewOpen` flips. A "Back to theme" button at
          the top dismisses it. Desktop: unwinds to a normal flex
          column inside the grid. */}
      <div
        className={cn(
          'absolute inset-0 flex min-h-0 flex-col gap-2 transition-transform duration-300 ease-out',
          'md:relative md:inset-auto md:translate-x-0 md:transition-none',
          offscreenRight,
          !mobilePreviewOpen && 'pointer-events-none md:pointer-events-auto',
        )}
        aria-hidden={!mobilePreviewOpen ? 'true' : undefined}
      >
        {/* Mobile-only back-to-controls row. Hidden on desktop. */}
        <div className="flex items-center gap-2 md:hidden">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMobilePreviewOpen(false)}
            className="-ml-2 gap-1.5"
          >
            <ArrowLeft className="size-4" />
            Back to theme
          </Button>
        </div>
        {defaultPageId && defaultPageData ? (
          <PreviewTabs tab={previewTab} onChange={setPreviewTab} />
        ) : null}
        <div className="flex min-h-0 flex-1 flex-col">
          {previewTab === 'live' && defaultPageId && defaultPageData ? (
            <InlineSitePreviewPanel
              pages={pages}
              defaultPageId={defaultPageId}
              defaultPageData={defaultPageData}
              tenant={tenant}
              theme={theme}
              mode={mode}
              liveUrl={liveUrl}
            />
          ) : (
            <ComponentsPreviewPanel theme={theme} mode={mode} />
          )}
        </div>
      </div>

      <DirtyBanner
        isDirty={isDirty}
        state={saveState}
        onSave={() => {
          void save();
        }}
        onDiscard={discard}
      />
    </div>
  );
}

/**
 * Mount / update a `<link rel="stylesheet">` pointing at
 * `fonts.googleapis.com/css2` for every Google family referenced
 * by the current draft theme. Scoped to a single `<link>` node
 * via id `__modules-fm-theme-fonts-preview`.
 *
 * Lives on `<ThemeEditor>` (not `<FontPickerCard>`) so the link
 * exists on first paint — without this, the right-pane previews
 * fall back to the system font stack until the artist visits the
 * Typography tab. The tenant site's server-rendered layout
 * handles its own equivalent at
 * `apps/web/app/s/[host]/layout.tsx`.
 */
function useFontsPreviewLink(theme: {
  vars: { light?: Record<string, string>; dark?: Record<string, string> };
}) {
  const families = useMemo(
    () => extractFontFamilies(theme),
    [
      theme.vars.light?.['font-sans'],
      theme.vars.light?.['font-display'],
      theme.vars.light?.['font-serif'],
      theme.vars.light?.['font-mono'],
      theme.vars.dark?.['font-sans'],
      theme.vars.dark?.['font-display'],
      theme.vars.dark?.['font-serif'],
      theme.vars.dark?.['font-mono'],
    ],
  );

  useEffect(() => {
    const href = googleFontsHref(families);
    const id = '__modules-fm-theme-fonts-preview';
    const existing = document.getElementById(id) as HTMLLinkElement | null;
    if (!href) {
      existing?.remove();
      return;
    }
    if (existing) {
      if (existing.href !== href) existing.href = href;
      return;
    }
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
  }, [families]);
}
