'use client';

/**
 * Top-level theme editor. Orchestrates:
 *   - in-progress `TenantTheme` state
 *   - active light / dark mode (shared between controls panel and preview)
 *   - 500ms debounced auto-save via the `updateTheme` server action
 *   - a "Saving / Saved / Failed" dirty banner
 *
 * Write semantics:
 *   - Most vars are mode-specific: edits to `background` in light
 *     mode only touch `vars.light.background`.
 *   - `MODE_SHARED_VARS` (radius, font-sans, font-display) write to
 *     BOTH maps in one call so the artist isn't forced to duplicate
 *     trivially-shared edits.
 *   - `setVar` + `resetVar` both produce a new `TenantTheme`
 *     reference so the debounced effect sees a change; downstream
 *     components re-render through the usual identity-change path.
 *   - An empty value after trim resets the override for that key
 *     (same effect as clicking Reset) — saves a click when the
 *     artist clears a field and tabs away.
 *
 * Preset-paste (update_05) and fonts picker (update_04) will slot
 * into the top of this component; the shape here intentionally
 * leaves room.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  MODE_SHARED_VAR_SET,
  type AcceptedVarName,
  type ShadcnVarName,
  type ThemeUpdateInput,
} from '@modules-fm/tenant/theme';

import { updateTheme, type UpdateThemeResult } from '../_actions';

import { ComponentsPreviewPanel } from './components-preview-panel';
import { DirtyBanner, type SaveState } from './dirty-banner';
import { FontPickerCard } from './font-picker-card';
import { ModeSwitcher, type Mode } from './mode-switcher';
import { PresetImportCard } from './preset-import-card';
import { PreviewTabs, type PreviewTab } from './preview-tabs';
import { SitePreviewPanel, type PreviewPage } from './site-preview-panel';
import { ThemeControlsPanel } from './theme-controls-panel';

// Storage map widens to AcceptedVarName so paste imports of
// tweakcn-shaped vars (shadow scale, font-serif/mono, tracking,
// spacing) round-trip losslessly. The editor's controls panel +
// font picker still operate on the strict ShadcnVarName set —
// extras flow through storage and the serializer untouched.
type VarMap = Partial<Record<AcceptedVarName, string>>;

export type InitialTheme = {
  vars?: {
    light?: VarMap;
    dark?: VarMap;
  } | null;
};

const SAVE_DEBOUNCE_MS = 500;
const SAVED_FLASH_MS = 1600;

function cloneTheme(theme: InitialTheme | null | undefined): {
  vars: { light: VarMap; dark: VarMap };
} {
  return {
    vars: {
      light: { ...(theme?.vars?.light ?? {}) },
      dark: { ...(theme?.vars?.dark ?? {}) },
    },
  };
}

function themesEqual(
  a: { vars: { light: VarMap; dark: VarMap } },
  b: { vars: { light: VarMap; dark: VarMap } },
): boolean {
  return (
    stableJson(a.vars.light) === stableJson(b.vars.light) &&
    stableJson(a.vars.dark) === stableJson(b.vars.dark)
  );
}

function stableJson(map: VarMap): string {
  const keys = Object.keys(map).sort();
  const out: Record<string, string> = {};
  for (const k of keys) {
    const v = map[k as AcceptedVarName];
    if (typeof v === 'string') out[k] = v;
  }
  return JSON.stringify(out);
}

function withCleaned(map: VarMap): VarMap {
  const out: VarMap = {};
  for (const [k, v] of Object.entries(map)) {
    if (typeof v === 'string' && v.length > 0) out[k as AcceptedVarName] = v;
  }
  return out;
}

export function ThemeEditor({
  initialTheme,
  pages,
  tenantOrigin,
}: {
  initialTheme: InitialTheme;
  pages: PreviewPage[];
  /** Origin the live-preview iframe points at, e.g. `http://demo.localhost:3000`. */
  tenantOrigin: string;
}) {
  const [theme, setTheme] = useState(() => cloneTheme(initialTheme));
  const [mode, setMode] = useState<Mode>('light');
  const [previewTab, setPreviewTab] = useState<PreviewTab>(
    pages.length > 0 ? 'live' : 'components',
  );
  const [saveState, setSaveState] = useState<SaveState>({ kind: 'idle' });

  const lastSavedRef = useRef(cloneTheme(initialTheme));
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedFlashRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setVar = useCallback(
    (name: ShadcnVarName, value: string) => {
      const trimmed = value.trim();
      setTheme((prev) => {
        const next = cloneTheme(prev);
        const apply = (map: VarMap) => {
          if (trimmed.length === 0) {
            delete map[name];
          } else {
            map[name] = trimmed;
          }
        };
        if (MODE_SHARED_VAR_SET.has(name)) {
          apply(next.vars.light);
          apply(next.vars.dark);
        } else {
          apply(mode === 'light' ? next.vars.light : next.vars.dark);
        }
        return next;
      });
    },
    [mode],
  );

  const resetVar = useCallback(
    (name: ShadcnVarName) => {
      setTheme((prev) => {
        const next = cloneTheme(prev);
        const clear = (map: VarMap) => {
          delete map[name];
        };
        if (MODE_SHARED_VAR_SET.has(name)) {
          clear(next.vars.light);
          clear(next.vars.dark);
        } else {
          clear(mode === 'light' ? next.vars.light : next.vars.dark);
        }
        return next;
      });
    },
    [mode],
  );

  /**
   * Replace (or merge) theme state from a parsed preset. Reuses
   * the existing debounced-save path: `setTheme` triggers the
   * save effect, so no special server call is needed here.
   */
  const applyPreset = useCallback(
    (
      incoming: { light?: VarMap; dark?: VarMap },
      replace: boolean,
    ) => {
      setTheme((prev) => {
        const base = replace
          ? { vars: { light: {} as VarMap, dark: {} as VarMap } }
          : cloneTheme(prev);
        for (const [k, v] of Object.entries(incoming.light ?? {})) {
          base.vars.light[k as AcceptedVarName] = v;
        }
        for (const [k, v] of Object.entries(incoming.dark ?? {})) {
          base.vars.dark[k as AcceptedVarName] = v;
        }
        return base;
      });
    },
    [],
  );

  /**
   * Debounced save: any change to `theme` schedules a save 500ms
   * later; every further change resets the timer. On the timer,
   * we diff against `lastSavedRef` and skip the round-trip if the
   * current state already matches what's persisted.
   */
  useEffect(() => {
    if (themesEqual(theme, lastSavedRef.current)) return;

    setSaveState({ kind: 'saving' });
    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(async () => {
      const snapshot = cloneTheme(theme);
      const payload: ThemeUpdateInput = {
        vars: {
          light: withCleaned(snapshot.vars.light),
          dark: withCleaned(snapshot.vars.dark),
        },
      };
      let result: UpdateThemeResult;
      try {
        result = await updateTheme(payload);
      } catch (err) {
        result = {
          ok: false,
          error: err instanceof Error ? err.message : 'Unknown error',
        };
      }
      if (result.ok) {
        lastSavedRef.current = snapshot;
        setSaveState({ kind: 'saved' });
        if (savedFlashRef.current) clearTimeout(savedFlashRef.current);
        savedFlashRef.current = setTimeout(() => {
          setSaveState({ kind: 'idle' });
        }, SAVED_FLASH_MS);
      } else {
        setSaveState({ kind: 'error', message: result.error });
      }
    }, SAVE_DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // stableJson-based dep to avoid re-running on identical objects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stableJson(theme.vars.light), stableJson(theme.vars.dark)]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (savedFlashRef.current) clearTimeout(savedFlashRef.current);
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <ModeSwitcher mode={mode} onChange={setMode} />
        <DirtyBanner state={saveState} />
      </div>

      <PresetImportCard
        currentLight={theme.vars.light}
        currentDark={theme.vars.dark}
        onApply={applyPreset}
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <div className="space-y-6">
          <FontPickerCard
            lightVars={theme.vars.light}
            darkVars={theme.vars.dark}
            setVar={setVar}
            resetVar={resetVar}
          />
          <ThemeControlsPanel
            mode={mode}
            lightVars={theme.vars.light}
            darkVars={theme.vars.dark}
            setVar={setVar}
            resetVar={resetVar}
          />
        </div>
        <div className="space-y-3 lg:sticky lg:top-6 lg:self-start">
          {pages.length > 0 ? (
            <PreviewTabs tab={previewTab} onChange={setPreviewTab} />
          ) : null}
          {previewTab === 'live' && pages.length > 0 ? (
            <SitePreviewPanel
              pages={pages}
              tenantOrigin={tenantOrigin}
              theme={theme}
              mode={mode}
            />
          ) : (
            <ComponentsPreviewPanel theme={theme} mode={mode} />
          )}
        </div>
      </div>
    </div>
  );
}
