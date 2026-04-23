'use client';

/**
 * BuilderProvider — local-first edition.
 *
 * State is split between two layers:
 *   - **Persistent, cross-tab, dirty-aware** — the page's `{ draft,
 *     synced, isDirty }` row in the `pageBuilderDraftCollection`
 *     (TanStack DB + localStorage). Every block / page-meta mutation
 *     writes here; the server is never touched on edit.
 *   - **Ephemeral, UI-only** — `selectedBlockId`, `paletteSearch`,
 *     `saveStatus`, `conflictPrompt`. Plain React reducer; lost on
 *     navigation away, which is the correct behaviour.
 *
 * The public `useBuilder()` surface is preserved from slice E so
 * canvas / palette / inspector / outline / top-bar don't need to
 * change. A few additions: `saveDraft()`, `discardDraft()`, and
 * `state.isDirty` for the dirty banner and the top-bar primary
 * action.
 *
 * See `apps/web/collections/page-builder-draft.ts` for the row
 * shape + the rationale behind `isDirty` as an explicit flag
 * instead of a derived deep-equal.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { getModule } from '@modules-fm/modules/registry';

import { commitPageDraft } from '../_actions';
import {
  pageBuilderDraftCollection,
  type PageBuilderDraftRow,
  type PageBuilderDraftSnapshot,
} from '../../../../../../collections/page-builder-draft';
import type {
  BuilderBlock,
  PageMeta,
  SaveStatus,
} from './builder-types';

type BuilderState = {
  page: PageMeta;
  blocks: BuilderBlock[];
  selectedBlockId: string | null;
  paletteSearch: string;
  saveStatus: SaveStatus;
  isDirty: boolean;
};

type ConflictPromptState = {
  localUpdatedAt: string;
  serverUpdatedAt: string;
};

type EphemeralState = {
  selectedBlockId: string | null;
  paletteSearch: string;
  saveStatus: SaveStatus;
};

type EphemeralAction =
  | { type: 'SELECT_BLOCK'; id: string | null }
  | { type: 'SET_PALETTE_SEARCH'; value: string }
  | { type: 'SET_SAVE_STATUS'; status: SaveStatus };

function ephemeralReducer(
  state: EphemeralState,
  action: EphemeralAction,
): EphemeralState {
  switch (action.type) {
    case 'SELECT_BLOCK':
      return { ...state, selectedBlockId: action.id };
    case 'SET_PALETTE_SEARCH':
      return { ...state, paletteSearch: action.value };
    case 'SET_SAVE_STATUS':
      return { ...state, saveStatus: action.status };
  }
}

type BuilderContextValue = {
  state: BuilderState;
  /** Palette click → append to local draft + select. */
  addBlock: (input: {
    moduleSlug: string;
    blockSlug: string;
    config: Record<string, unknown>;
  }) => Promise<void>;
  /** Duplicate = insert a copy of this block's config at position+1. */
  duplicateBlock: (blockId: string) => Promise<void>;
  /** Inspector edit → patch local draft. Synchronous. */
  updateBlockConfig: (blockId: string, config: Record<string, unknown>) => void;
  /** Toolbar / inspector trash. */
  removeBlock: (blockId: string) => Promise<void>;
  /** Drag reorder → local draft. Synchronous. */
  reorderBlocks: (orderedIds: string[]) => void;
  /** Move selected block up/down by one; no-op at edges. */
  moveBlock: (blockId: string, direction: 'up' | 'down') => void;
  /** Top-bar selection — click on canvas, palette, etc. */
  selectBlock: (id: string | null) => void;
  /** Palette search box. */
  setPaletteSearch: (v: string) => void;
  /** Settings dialog title/slug patch — local draft only. */
  updatePageMeta: (
    patch: Partial<Pick<PageMeta, 'title' | 'slug'>>,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  /**
   * Page-status setter. Used after publish / unpublish completes to
   * reflect the new canonical state in BOTH draft and synced —
   * status transitions don't go through commit, so we update both
   * sides to keep `isDirty` honest.
   */
  setPageStatus: (next: 'draft' | 'published') => void;
  /**
   * Flush the local draft to the server in one transaction. Updates
   * `synced` + clears `isDirty` on success.
   */
  saveDraft: () => Promise<{ ok: true } | { ok: false; error: string }>;
  /** Revert draft back to synced. Clears `isDirty`. */
  discardDraft: () => void;
  /** Conflict prompt state for the mount-time "server advanced" check. */
  conflictPrompt: ConflictPromptState | null;
  resolveConflict: (action: 'keep' | 'discard') => void;
};

const BuilderContext = createContext<BuilderContextValue | null>(null);

type BuilderProviderProps = {
  initialPage: PageMeta;
  initialBlocks: BuilderBlock[];
  children: ReactNode;
};

function normaliseBlocks(blocks: BuilderBlock[]): BuilderBlock[] {
  return [...blocks].sort((a, b) => a.position - b.position);
}

function buildInitialSnapshot(
  page: PageMeta,
  blocks: BuilderBlock[],
): PageBuilderDraftSnapshot {
  return { page, blocks: normaliseBlocks(blocks) };
}

export function BuilderProvider({
  initialPage,
  initialBlocks,
  children,
}: BuilderProviderProps) {
  const [ephemeral, dispatch] = useReducer(ephemeralReducer, {
    selectedBlockId: null,
    paletteSearch: '',
    saveStatus: { phase: 'idle' as const },
  });

  const [conflictPrompt, setConflictPrompt] =
    useState<ConflictPromptState | null>(null);

  // Seed the collection on mount (idempotent) + detect server-ahead
  // conflicts. Waits for `preload()` to resolve so we read
  // fully-rehydrated localStorage state before deciding whether to
  // seed — otherwise a fresh row can race ahead of the saved one
  // and overwrite unsaved local edits on reload.
  const seededRef = useRef(false);
  useEffect(() => {
    if (seededRef.current) return;
    seededRef.current = true;

    let cancelled = false;
    (async () => {
      await pageBuilderDraftCollection.preload();
      if (cancelled) return;

      const existing = pageBuilderDraftCollection.get(initialPage.id);
      if (!existing) {
        const snapshot = buildInitialSnapshot(initialPage, initialBlocks);
        pageBuilderDraftCollection.insert({
          pageId: initialPage.id,
          draft: snapshot,
          synced: snapshot,
          isDirty: false,
        });
        return;
      }

      // Conflict check. If the server's `updatedAt` is strictly newer
      // than what we last synced against, another actor advanced the
      // page and the user needs to decide.
      const localSyncedMs = Date.parse(existing.synced.page.updatedAt);
      const serverMs = Date.parse(initialPage.updatedAt);
      if (Number.isFinite(localSyncedMs) && Number.isFinite(serverMs)) {
        if (localSyncedMs < serverMs) {
          setConflictPrompt({
            localUpdatedAt: existing.synced.page.updatedAt,
            serverUpdatedAt: initialPage.updatedAt,
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialPage, initialBlocks]);

  // Subscribe to the collection row for this pageId via
  // `subscribeChanges` — `useLiveQuery` wraps `useSyncExternalStore`
  // unconditionally, which throws during SSR because the
  // localStorage-backed collection can't provide a server snapshot.
  // A plain useState + effect-driven subscription sidesteps that
  // without losing reactivity.
  const [row, setRow] = useState<PageBuilderDraftRow | undefined>(undefined);
  useEffect(() => {
    const update = () => {
      const next = pageBuilderDraftCollection.get(initialPage.id) as
        | PageBuilderDraftRow
        | undefined;
      setRow(next);
    };
    // Initial read — may be undefined until the seed effect inserts.
    update();
    const sub = pageBuilderDraftCollection.subscribeChanges(() => update());
    return () => sub.unsubscribe();
  }, [initialPage.id]);

  const state = useMemo<BuilderState>(() => {
    if (row) {
      return {
        page: row.draft.page,
        blocks: normaliseBlocks(row.draft.blocks),
        selectedBlockId: ephemeral.selectedBlockId,
        paletteSearch: ephemeral.paletteSearch,
        saveStatus: ephemeral.saveStatus,
        isDirty: row.isDirty,
      };
    }
    return {
      page: initialPage,
      blocks: normaliseBlocks(initialBlocks),
      selectedBlockId: ephemeral.selectedBlockId,
      paletteSearch: ephemeral.paletteSearch,
      saveStatus: ephemeral.saveStatus,
      isDirty: false,
    };
  }, [row, ephemeral, initialPage, initialBlocks]);

  /**
   * Mutate the row's `draft` and flip `isDirty` atomically. The draft
   * mutator is given a mutable proxy (the collection uses Immer under
   * the hood) so consumers can freely `push` / splice / reassign.
   */
  const mutateDraft = useCallback(
    (recipe: (draft: PageBuilderDraftSnapshot) => void) => {
      pageBuilderDraftCollection.update(initialPage.id, (r) => {
        recipe(r.draft);
        r.isDirty = true;
      });
    },
    [initialPage.id],
  );

  const addBlock = useCallback<BuilderContextValue['addBlock']>(
    async (input) => {
      const mod = getModule(input.moduleSlug);
      const moduleVersion = mod?.manifest.version ?? 1;
      const newBlock: BuilderBlock = {
        id: crypto.randomUUID(),
        pageId: initialPage.id,
        moduleSlug: input.moduleSlug,
        blockSlug: input.blockSlug,
        moduleVersion,
        position: 0,
        config: input.config,
      };
      mutateDraft((d) => {
        const maxPos = d.blocks.reduce((m, b) => Math.max(m, b.position), -1);
        newBlock.position = maxPos + 1;
        d.blocks.push(newBlock);
      });
      dispatch({ type: 'SELECT_BLOCK', id: newBlock.id });
    },
    [mutateDraft, initialPage.id],
  );

  const duplicateBlock = useCallback<BuilderContextValue['duplicateBlock']>(
    async (blockId) => {
      const src = state.blocks.find((b) => b.id === blockId);
      if (!src) return;
      const newBlock: BuilderBlock = {
        id: crypto.randomUUID(),
        pageId: initialPage.id,
        moduleSlug: src.moduleSlug,
        blockSlug: src.blockSlug,
        moduleVersion: src.moduleVersion,
        position: src.position + 1,
        config: { ...src.config },
      };
      mutateDraft((d) => {
        // Bump positions on every block after the source, then splice.
        const srcIdx = d.blocks.findIndex((b) => b.id === blockId);
        if (srcIdx === -1) {
          d.blocks.push(newBlock);
          return;
        }
        for (let i = srcIdx + 1; i < d.blocks.length; i += 1) {
          const b = d.blocks[i]!;
          d.blocks[i] = { ...b, position: b.position + 1 };
        }
        d.blocks.splice(srcIdx + 1, 0, newBlock);
      });
      dispatch({ type: 'SELECT_BLOCK', id: newBlock.id });
    },
    [mutateDraft, state.blocks, initialPage.id],
  );

  const removeBlock = useCallback<BuilderContextValue['removeBlock']>(
    async (blockId) => {
      mutateDraft((d) => {
        d.blocks = d.blocks.filter((b) => b.id !== blockId);
      });
      if (ephemeral.selectedBlockId === blockId) {
        dispatch({ type: 'SELECT_BLOCK', id: null });
      }
    },
    [mutateDraft, ephemeral.selectedBlockId],
  );

  const updateBlockConfig = useCallback<
    BuilderContextValue['updateBlockConfig']
  >(
    (blockId, config) => {
      mutateDraft((d) => {
        d.blocks = d.blocks.map((b) =>
          b.id === blockId ? { ...b, config } : b,
        );
      });
    },
    [mutateDraft],
  );

  const reorderBlocks = useCallback<BuilderContextValue['reorderBlocks']>(
    (orderedIds) => {
      mutateDraft((d) => {
        const byId = new Map(d.blocks.map((b) => [b.id, b] as const));
        d.blocks = orderedIds
          .map((id, i) => {
            const src = byId.get(id);
            return src ? { ...src, position: i } : null;
          })
          .filter((b): b is BuilderBlock => b !== null);
      });
    },
    [mutateDraft],
  );

  const moveBlock = useCallback<BuilderContextValue['moveBlock']>(
    (blockId, direction) => {
      const idx = state.blocks.findIndex((b) => b.id === blockId);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= state.blocks.length) return;
      const next = [...state.blocks];
      const tmp = next[idx]!;
      next[idx] = next[targetIdx]!;
      next[targetIdx] = tmp;
      reorderBlocks(next.map((b) => b.id));
    },
    [reorderBlocks, state.blocks],
  );

  const selectBlock = useCallback<BuilderContextValue['selectBlock']>(
    (id) => {
      dispatch({ type: 'SELECT_BLOCK', id });
    },
    [],
  );

  const setPaletteSearch = useCallback<
    BuilderContextValue['setPaletteSearch']
  >((value) => {
    dispatch({ type: 'SET_PALETTE_SEARCH', value });
  }, []);

  const updatePageMeta = useCallback<BuilderContextValue['updatePageMeta']>(
    async (patch) => {
      mutateDraft((d) => {
        d.page = {
          ...d.page,
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.slug !== undefined ? { slug: patch.slug } : {}),
        };
      });
      return { ok: true };
    },
    [mutateDraft],
  );

  const setPageStatus = useCallback<BuilderContextValue['setPageStatus']>(
    (next) => {
      // Status transitions happen server-side via publishPage /
      // unpublishPage. Reflect the new canonical state in BOTH
      // `draft` and `synced` so the UI updates without marking the
      // page dirty.
      pageBuilderDraftCollection.update(initialPage.id, (r) => {
        const publishedAt =
          next === 'published' ? new Date().toISOString() : null;
        r.draft.page = { ...r.draft.page, status: next, publishedAt };
        r.synced.page = { ...r.synced.page, status: next, publishedAt };
      });
    },
    [initialPage.id],
  );

  const saveDraft = useCallback<BuilderContextValue['saveDraft']>(
    async () => {
      const current = pageBuilderDraftCollection.get(initialPage.id);
      if (!current) return { ok: false as const, error: 'No draft to save' };

      dispatch({ type: 'SET_SAVE_STATUS', status: { phase: 'saving' } });
      const result = await commitPageDraft({
        pageId: initialPage.id,
        page: {
          title: current.draft.page.title,
          slug: current.draft.page.slug,
        },
        blocks: current.draft.blocks.map((b) => ({
          id: b.id,
          moduleSlug: b.moduleSlug,
          blockSlug: b.blockSlug,
          moduleVersion: b.moduleVersion,
          position: b.position,
          config: b.config,
        })),
      });

      if (!result.ok) {
        dispatch({
          type: 'SET_SAVE_STATUS',
          status: { phase: 'error', message: result.error },
        });
        return { ok: false as const, error: result.error };
      }

      const newSynced: PageBuilderDraftSnapshot = {
        page: {
          id: result.page.id,
          slug: result.page.slug,
          title: result.page.title,
          status: result.page.status,
          publishedAt: result.page.publishedAt,
          updatedAt: result.page.updatedAt,
        },
        blocks: result.blocks.map((b) => ({
          id: b.id,
          pageId: b.pageId,
          moduleSlug: b.moduleSlug,
          blockSlug: b.blockSlug,
          moduleVersion: b.moduleVersion,
          position: b.position,
          config: b.config,
        })),
      };
      pageBuilderDraftCollection.update(initialPage.id, (r) => {
        r.draft = newSynced;
        r.synced = newSynced;
        r.isDirty = false;
      });
      dispatch({
        type: 'SET_SAVE_STATUS',
        status: { phase: 'saved', at: Date.now() },
      });
      return { ok: true as const };
    },
    [initialPage.id],
  );

  const discardDraft = useCallback<BuilderContextValue['discardDraft']>(() => {
    pageBuilderDraftCollection.update(initialPage.id, (r) => {
      r.draft = r.synced;
      r.isDirty = false;
    });
    dispatch({ type: 'SELECT_BLOCK', id: null });
  }, [initialPage.id]);

  const resolveConflict = useCallback<BuilderContextValue['resolveConflict']>(
    (action) => {
      if (action === 'discard') {
        // Replace both sides with the (fresher) server snapshot.
        const snapshot = buildInitialSnapshot(initialPage, initialBlocks);
        pageBuilderDraftCollection.update(initialPage.id, (r) => {
          r.draft = snapshot;
          r.synced = snapshot;
          r.isDirty = false;
        });
      } else {
        // Keep local draft; update `synced` to the fresher server
        // snapshot so we can still detect the next conflict. The
        // local draft now differs from synced → mark dirty so the
        // banner prompts the user to Save / Discard.
        const snapshot = buildInitialSnapshot(initialPage, initialBlocks);
        pageBuilderDraftCollection.update(initialPage.id, (r) => {
          r.synced = snapshot;
          r.isDirty = true;
        });
      }
      setConflictPrompt(null);
    },
    [initialPage, initialBlocks],
  );

  const value = useMemo<BuilderContextValue>(
    () => ({
      state,
      addBlock,
      duplicateBlock,
      updateBlockConfig,
      removeBlock,
      reorderBlocks,
      moveBlock,
      selectBlock,
      setPaletteSearch,
      updatePageMeta,
      setPageStatus,
      saveDraft,
      discardDraft,
      conflictPrompt,
      resolveConflict,
    }),
    [
      state,
      addBlock,
      duplicateBlock,
      updateBlockConfig,
      removeBlock,
      reorderBlocks,
      moveBlock,
      selectBlock,
      setPaletteSearch,
      updatePageMeta,
      setPageStatus,
      saveDraft,
      discardDraft,
      conflictPrompt,
      resolveConflict,
    ],
  );

  return (
    <BuilderContext.Provider value={value}>{children}</BuilderContext.Provider>
  );
}

export function useBuilder(): BuilderContextValue {
  const ctx = useContext(BuilderContext);
  if (!ctx) {
    throw new Error('useBuilder must be used inside <BuilderProvider>');
  }
  return ctx;
}
