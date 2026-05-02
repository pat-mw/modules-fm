'use client';

/**
 * TanStack DB collection backing the theme editor's local-first draft
 * layer. One row per `tenantId`. Every theme edit writes here
 * (synchronous, reactive, cross-tab). The server is only touched on
 * explicit Save / Publish via the `commitTheme` server action.
 *
 * ## Why local-first
 *
 * Pre-update_11 the editor auto-saved 500ms after a blur. That had
 * two failure modes the artist could feel:
 *   1. "Did this even save?" — the dirty banner flashed
 *      Saving / Saved fast enough that subsequent edits felt
 *      unconnected to the persisted state.
 *   2. Closing the tab during the debounce window lost the edit.
 *
 * The fix is the same one the page builder uses: a TanStack DB row
 * keyed by `tenantId`, persisted to localStorage, plus an explicit
 * Save / Discard banner. The artist always knows whether their
 * edits have hit the server.
 *
 * ## Row shape
 *
 * - `draft`  — current local theme the UI reads from. Editor maps,
 *              preview iframe, font picker all source from here.
 * - `synced` — last server-canonical theme. Used for Discard
 *              (revert to this) and on-mount conflict detection
 *              (compare against the server's current theme).
 * - `isDirty` — explicit flag flipped by mutation events. Cleared
 *              on successful Save and on Discard.
 *
 * If the user edits and reverts to an identical state, `isDirty`
 * stays `true`. Same MVP trade-off as the page builder: Save
 * becomes a near-no-op there, Discard snaps to the same data.
 *
 * ## Isolation rule
 *
 * **Only `<ThemeEditor>` and its direct children read this
 * collection.** Page-builder canvas, modules list, settings, and
 * the live tenant site all read theme via the server-side
 * `resolveTenant` path — they see the DB row, never the local
 * draft. This is the load-bearing guarantee that an unsaved theme
 * draft doesn't bleed into other workflows. Enforced by code
 * review + grep: `themeDraftCollection` should appear only inside
 * `apps/web/app/(platform)/dashboard/(shell)/theme/`.
 *
 * Cross-origin localStorage isolation also helps: the dashboard
 * origin's localStorage is invisible to the tenant origin's JS,
 * so a visitor at `<slug>.modules.fm` cannot read draft state on
 * their own. The only path from draft to iframe is the explicit
 * `postMessage` bridge sent by `<SitePreviewPanel>`, which only
 * mounts on `/dashboard/theme`.
 *
 * ## Cross-tab sync
 *
 * `localStorageCollectionOptions` auto-subscribes to `storage`
 * events. Two dashboard tabs on `/dashboard/theme` reactively see
 * each other's edits — including the `isDirty` flag.
 *
 * ## Explicit save
 *
 * Mutation handlers (`onInsert` / `onUpdate` / `onDelete`) are
 * intentionally omitted so every local edit stays local until the
 * banner-Save button fires. Flushing is done via the `commitTheme`
 * server action, not the collection's auto-sync machinery.
 *
 * ## Location
 *
 * Lives at `apps/web/collections/` alongside `page-builder-draft.ts`.
 * Same convention; same caveats around future relocation to a
 * shared `collections/` package — see
 * `apps/docs/content/docs/tanstack-db-collections.mdx`.
 */

import { createCollection } from '@tanstack/react-db';
import { localStorageCollectionOptions } from '@tanstack/db';
import { z } from 'zod';

/**
 * The DB layer types `tenants.theme.vars.{light,dark}` as a wide
 * `Record<string, string>` (validation lives at the
 * `tenants.updateTheme` oRPC boundary, not in `packages/db`). The
 * collection mirrors that wide shape — narrowing to
 * `Partial<Record<AcceptedVarName, string>>` here would force a
 * `@modules-fm/tenant` dep on this client-side module, which is
 * fine, but the wide shape is sufficient for storage. The Zod gate
 * still runs on every `commitTheme` call.
 */
const varMapSchema = z.record(z.string(), z.string());

const themeShapeSchema = z.object({
  vars: z
    .object({
      light: varMapSchema.optional(),
      dark: varMapSchema.optional(),
    })
    .optional(),
  /**
   * Which scheme the live tenant site renders. Persisted on Save.
   * Editor's mode toggle = published mode; v1 emits `light-only`
   * or `dark-only` unconditionally (no `@media` fallback).
   */
  defaultMode: z.enum(['light', 'dark']).optional(),
  /**
   * When true, the public site emits both modes' CSS and the
   * root-mounted `next-themes` provider flips `<html>.dark` at
   * runtime via a visitor-side toggle block. See update_05.md.
   */
  userToggleable: z.boolean().optional(),
});

export const themeDraftRowSchema = z.object({
  tenantId: z.string(),
  draft: themeShapeSchema,
  synced: themeShapeSchema,
  isDirty: z.boolean(),
});

export type ThemeDraftShape = z.infer<typeof themeShapeSchema>;
export type ThemeDraftRow = z.infer<typeof themeDraftRowSchema>;

/** Single localStorage key; rows keyed internally by `tenantId`. */
export const THEME_DRAFT_STORAGE_KEY = 'modules-fm:theme-drafts';

export const themeDraftCollection = createCollection(
  localStorageCollectionOptions({
    id: 'theme-drafts',
    storageKey: THEME_DRAFT_STORAGE_KEY,
    schema: themeDraftRowSchema,
    getKey: (row) => row.tenantId,
  }),
);

/**
 * Stable canonical-JSON form of a theme — sorts keys so two themes
 * with the same data produce the same string. Used by the editor's
 * isDirty computation to flip false when the user's edits match the
 * synced state exactly.
 */
export function canonicalThemeJson(theme: ThemeDraftShape): string {
  const sortMap = (
    map: Record<string, string> | undefined,
  ): Record<string, string> => {
    if (!map) return {};
    const out: Record<string, string> = {};
    for (const k of Object.keys(map).sort()) {
      const v = map[k];
      if (typeof v === 'string') out[k] = v;
    }
    return out;
  };
  return JSON.stringify({
    light: sortMap(theme.vars?.light),
    dark: sortMap(theme.vars?.dark),
    defaultMode: theme.defaultMode ?? 'light',
    userToggleable: theme.userToggleable ?? false,
  });
}

export function themesEqual(a: ThemeDraftShape, b: ThemeDraftShape): boolean {
  return canonicalThemeJson(a) === canonicalThemeJson(b);
}
