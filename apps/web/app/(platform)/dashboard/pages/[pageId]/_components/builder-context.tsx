'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from 'react';

import {
  createBlock as createBlockAction,
  removeBlock as removeBlockAction,
  reorderBlocks as reorderBlocksAction,
  updateBlock as updateBlockAction,
  updatePageMeta as updatePageMetaAction,
} from '../_actions';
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
};

type Action =
  | { type: 'SELECT_BLOCK'; id: string | null }
  | { type: 'APPEND_BLOCK'; block: BuilderBlock }
  | { type: 'INSERT_AFTER'; afterId: string; block: BuilderBlock }
  | { type: 'REPLACE_BLOCK'; block: BuilderBlock }
  | { type: 'REMOVE_BLOCK'; id: string }
  | { type: 'REORDER_BLOCKS'; orderedIds: string[] }
  | { type: 'PATCH_BLOCK_CONFIG'; id: string; config: Record<string, unknown> }
  | { type: 'SET_PAGE_META'; patch: Partial<PageMeta> }
  | { type: 'SET_PALETTE_SEARCH'; value: string }
  | { type: 'SET_SAVE_STATUS'; status: SaveStatus };

function reducer(state: BuilderState, action: Action): BuilderState {
  switch (action.type) {
    case 'SELECT_BLOCK':
      return { ...state, selectedBlockId: action.id };
    case 'APPEND_BLOCK':
      return {
        ...state,
        blocks: [...state.blocks, action.block].sort(
          (a, b) => a.position - b.position,
        ),
        selectedBlockId: action.block.id,
      };
    case 'INSERT_AFTER': {
      // Mirror the server's atomic shift: bump positions on every
      // block after the source, then splice the new block in right
      // after the source. Keeps client + DB state consistent without
      // a separate reorder round-trip.
      const srcIdx = state.blocks.findIndex((b) => b.id === action.afterId);
      if (srcIdx === -1) {
        return {
          ...state,
          blocks: [...state.blocks, action.block],
          selectedBlockId: action.block.id,
        };
      }
      const next = state.blocks.map((b, i) =>
        i > srcIdx ? { ...b, position: b.position + 1 } : b,
      );
      next.splice(srcIdx + 1, 0, action.block);
      return { ...state, blocks: next, selectedBlockId: action.block.id };
    }
    case 'REPLACE_BLOCK':
      return {
        ...state,
        blocks: state.blocks.map((b) =>
          b.id === action.block.id ? action.block : b,
        ),
      };
    case 'REMOVE_BLOCK': {
      const blocks = state.blocks.filter((b) => b.id !== action.id);
      return {
        ...state,
        blocks,
        selectedBlockId:
          state.selectedBlockId === action.id ? null : state.selectedBlockId,
      };
    }
    case 'REORDER_BLOCKS': {
      const byId = new Map(state.blocks.map((b) => [b.id, b]));
      const blocks = action.orderedIds
        .map((id, i) => {
          const src = byId.get(id);
          return src ? { ...src, position: i } : null;
        })
        .filter((b): b is BuilderBlock => b !== null);
      return { ...state, blocks };
    }
    case 'PATCH_BLOCK_CONFIG':
      return {
        ...state,
        blocks: state.blocks.map((b) =>
          b.id === action.id ? { ...b, config: action.config } : b,
        ),
      };
    case 'SET_PAGE_META':
      return { ...state, page: { ...state.page, ...action.patch } };
    case 'SET_PALETTE_SEARCH':
      return { ...state, paletteSearch: action.value };
    case 'SET_SAVE_STATUS':
      return { ...state, saveStatus: action.status };
  }
}

type BuilderContextValue = {
  state: BuilderState;
  /** Palette click → insert at end + select. */
  addBlock: (input: {
    moduleSlug: string;
    blockSlug: string;
    config: Record<string, unknown>;
  }) => Promise<void>;
  /** Duplicate = insert a copy of this block's config at position+1. */
  duplicateBlock: (blockId: string) => Promise<void>;
  /** Inspector edit → patch local + debounced save per-block. */
  updateBlockConfig: (blockId: string, config: Record<string, unknown>) => void;
  /** Toolbar / inspector trash. */
  removeBlock: (blockId: string) => Promise<void>;
  /** Drag reorder → local + debounced save (single trailing-edge timer). */
  reorderBlocks: (orderedIds: string[]) => void;
  /** Move selected block up/down by one; no-op at edges. */
  moveBlock: (blockId: string, direction: 'up' | 'down') => void;
  /** Top-bar selection — click on canvas, palette, etc. */
  selectBlock: (id: string | null) => void;
  /** Palette search box. */
  setPaletteSearch: (v: string) => void;
  /** Settings dialog title/slug patch — debounced. */
  updatePageMeta: (
    patch: Partial<Pick<PageMeta, 'title' | 'slug'>>,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** Page-status toggle — not debounced, runs immediately. */
  setPageStatus: (next: 'draft' | 'published') => void;
};

const BuilderContext = createContext<BuilderContextValue | null>(null);

type BuilderProviderProps = {
  initialPage: PageMeta;
  initialBlocks: BuilderBlock[];
  children: ReactNode;
};

export function BuilderProvider({
  initialPage,
  initialBlocks,
  children,
}: BuilderProviderProps) {
  const [state, dispatch] = useReducer(reducer, {
    page: initialPage,
    blocks: [...initialBlocks].sort((a, b) => a.position - b.position),
    selectedBlockId: null,
    paletteSearch: '',
    saveStatus: { phase: 'idle' },
  });

  /**
   * Per-block debounce timers for `updateBlock`. Keyed by block id so
   * simultaneous edits on different blocks don't collapse each other.
   * Per the Plan agent: a single pending-patches dict would let a
   * later block's patch overwrite an earlier block's pending write.
   */
  const blockTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  /** Single trailing-edge timer for reorder — always flush the latest
   *  orderedIds only (coalesce, don't queue). */
  const reorderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Single timer for page-meta title/slug. */
  const metaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /**
   * Track in-flight mutations with a tiny counter so `saveStatus`
   * reports the honest phase — multiple overlapping writes that all
   * succeed should land on a single "Saved just now" at the end.
   */
  const inFlightRef = useRef(0);

  const markSaveStart = useCallback(() => {
    inFlightRef.current += 1;
    dispatch({ type: 'SET_SAVE_STATUS', status: { phase: 'saving' } });
  }, []);

  const markSaveEnd = useCallback((err?: unknown) => {
    inFlightRef.current = Math.max(0, inFlightRef.current - 1);
    if (inFlightRef.current > 0) return;
    if (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to save changes';
      dispatch({
        type: 'SET_SAVE_STATUS',
        status: { phase: 'error', message },
      });
    } else {
      dispatch({
        type: 'SET_SAVE_STATUS',
        status: { phase: 'saved', at: Date.now() },
      });
    }
  }, []);

  const addBlock = useCallback<BuilderContextValue['addBlock']>(
    async (input) => {
      markSaveStart();
      try {
        const row = await createBlockAction({
          pageId: state.page.id,
          moduleSlug: input.moduleSlug,
          blockSlug: input.blockSlug,
          config: input.config,
        });
        dispatch({ type: 'APPEND_BLOCK', block: row });
        markSaveEnd();
      } catch (err) {
        markSaveEnd(err);
        throw err;
      }
    },
    [markSaveEnd, markSaveStart, state.page.id],
  );

  const duplicateBlock = useCallback<BuilderContextValue['duplicateBlock']>(
    async (blockId) => {
      const src = state.blocks.find((b) => b.id === blockId);
      if (!src) return;
      markSaveStart();
      try {
        const row = await createBlockAction({
          pageId: state.page.id,
          moduleSlug: src.moduleSlug,
          blockSlug: src.blockSlug,
          config: src.config,
          position: src.position + 1,
        });
        dispatch({ type: 'INSERT_AFTER', afterId: blockId, block: row });
        markSaveEnd();
      } catch (err) {
        markSaveEnd(err);
        throw err;
      }
    },
    [markSaveEnd, markSaveStart, state.blocks, state.page.id],
  );

  const removeBlock = useCallback<BuilderContextValue['removeBlock']>(
    async (blockId) => {
      markSaveStart();
      try {
        await removeBlockAction(blockId);
        dispatch({ type: 'REMOVE_BLOCK', id: blockId });
        markSaveEnd();
      } catch (err) {
        markSaveEnd(err);
        throw err;
      }
    },
    [markSaveEnd, markSaveStart],
  );

  const updateBlockConfig = useCallback<
    BuilderContextValue['updateBlockConfig']
  >(
    (blockId, config) => {
      dispatch({ type: 'PATCH_BLOCK_CONFIG', id: blockId, config });
      const block = state.blocks.find((b) => b.id === blockId);
      if (!block) return;
      const existing = blockTimersRef.current.get(blockId);
      if (existing) clearTimeout(existing);
      const timer = setTimeout(async () => {
        blockTimersRef.current.delete(blockId);
        markSaveStart();
        try {
          const row = await updateBlockAction({
            blockId,
            moduleSlug: block.moduleSlug,
            blockSlug: block.blockSlug,
            config,
          });
          dispatch({ type: 'REPLACE_BLOCK', block: row });
          markSaveEnd();
        } catch (err) {
          markSaveEnd(err);
        }
      }, 500);
      blockTimersRef.current.set(blockId, timer);
    },
    [markSaveEnd, markSaveStart, state.blocks],
  );

  const flushReorderNow = useCallback(
    async (orderedIds: string[]) => {
      markSaveStart();
      try {
        await reorderBlocksAction(state.page.id, orderedIds);
        markSaveEnd();
      } catch (err) {
        markSaveEnd(err);
      }
    },
    [markSaveEnd, markSaveStart, state.page.id],
  );

  const reorderBlocks = useCallback<BuilderContextValue['reorderBlocks']>(
    (orderedIds) => {
      dispatch({ type: 'REORDER_BLOCKS', orderedIds });
      if (reorderTimerRef.current) clearTimeout(reorderTimerRef.current);
      reorderTimerRef.current = setTimeout(() => {
        reorderTimerRef.current = null;
        void flushReorderNow(orderedIds);
      }, 500);
    },
    [flushReorderNow],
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
      const orderedIds = next.map((b) => b.id);
      reorderBlocks(orderedIds);
    },
    [reorderBlocks, state.blocks],
  );

  const selectBlock = useCallback<BuilderContextValue['selectBlock']>((id) => {
    dispatch({ type: 'SELECT_BLOCK', id });
  }, []);

  const setPaletteSearch = useCallback<
    BuilderContextValue['setPaletteSearch']
  >((value) => {
    dispatch({ type: 'SET_PALETTE_SEARCH', value });
  }, []);

  const updatePageMeta = useCallback<BuilderContextValue['updatePageMeta']>(
    async (patch) => {
      dispatch({ type: 'SET_PAGE_META', patch });
      // Debounce — collapse rapid title/slug keystrokes into one write.
      if (metaTimerRef.current) clearTimeout(metaTimerRef.current);
      return new Promise((resolve) => {
        metaTimerRef.current = setTimeout(async () => {
          metaTimerRef.current = null;
          markSaveStart();
          const result = await updatePageMetaAction({
            pageId: state.page.id,
            ...patch,
          });
          if (result.ok) {
            dispatch({
              type: 'SET_PAGE_META',
              patch: {
                slug: result.page.slug,
                title: result.page.title,
              },
            });
            markSaveEnd();
            resolve({ ok: true });
          } else {
            markSaveEnd(new Error(result.error));
            resolve({ ok: false, error: result.error });
          }
        }, 500);
      });
    },
    [markSaveEnd, markSaveStart, state.page.id],
  );

  const setPageStatus = useCallback<BuilderContextValue['setPageStatus']>(
    (next) => {
      dispatch({
        type: 'SET_PAGE_META',
        patch: {
          status: next,
          publishedAt:
            next === 'published' ? new Date().toISOString() : null,
        },
      });
    },
    [],
  );

  /**
   * On route change / tab close, flush any pending per-block timers by
   * firing their current pending update synchronously. `sendBeacon` is
   * unreliable here (server actions aren't beacon endpoints); the best
   * practical flush is to clear the timers — the last keystroke is
   * lost if the user nukes the tab. Good enough for MVP; document as
   * a known trade.
   */
  useEffect(() => {
    const blockTimers = blockTimersRef.current;
    const reorderTimer = reorderTimerRef;
    const metaTimer = metaTimerRef;
    return () => {
      blockTimers.forEach((t) => clearTimeout(t));
      blockTimers.clear();
      if (reorderTimer.current) clearTimeout(reorderTimer.current);
      if (metaTimer.current) clearTimeout(metaTimer.current);
    };
  }, []);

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
