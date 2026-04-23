'use client';

/**
 * TanStack DB collection backing the Page Builder's local-first draft
 * layer. One row per `pageId`. Every builder mutation writes here
 * (synchronous, reactive, cross-tab). The server is only touched on
 * explicit Save / Publish.
 *
 * ## Row shape
 *
 * - `draft`  — current local state the UI reads from.
 * - `synced` — last known server-canonical snapshot. Used for Discard
 *              (revert) and for on-mount conflict detection
 *              (`synced.page.updatedAt` vs server's current
 *              `updatedAt`).
 * - `isDirty` — explicit flag flipped by mutation events. NOT derived
 *               by deep-comparing `draft` vs `synced` on every render
 *               — the page tree can be large, and this state is read
 *               on every keystroke. Mutations set `true`; Save /
 *               Discard / fresh-seed clear to `false`.
 *
 * If the user edits and then un-edits back to an identical state,
 * `isDirty` stays `true`. Acceptable MVP trade — Save is a near-no-op
 * at that point and Discard snaps back to the same data.
 *
 * ## Explicit save
 *
 * Mutation handlers (`onInsert` / `onUpdate` / `onDelete`) are
 * intentionally omitted so every local edit stays local until the
 * top-bar Save / Update live / banner-Save button fires. Flushing is
 * done via the `commitPageDraft` server action, not the collection's
 * auto-sync machinery.
 *
 * ## Cross-tab sync
 *
 * `localStorageCollectionOptions` auto-subscribes to `storage` events.
 * Two tabs on the same page reactively see each other's edits —
 * including the `isDirty` flag, since it's part of the row.
 *
 * ## Location
 *
 * Lives at `apps/web/collections/` because it's editor-specific for
 * now. Future collections shared across apps will move to a root
 * `collections/` package; see `apps/docs/content/docs/tanstack-db-collections.mdx`
 * for the rationale.
 */

import { createCollection } from '@tanstack/react-db';
import { localStorageCollectionOptions } from '@tanstack/db';
import { z } from 'zod';

const pageMetaSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  status: z.enum(['draft', 'published']),
  publishedAt: z.string().nullable(),
  updatedAt: z.string(),
});

const builderBlockSchema = z.object({
  id: z.string(),
  pageId: z.string(),
  moduleSlug: z.string(),
  blockSlug: z.string(),
  moduleVersion: z.number(),
  position: z.number(),
  config: z.record(z.string(), z.unknown()),
});

const snapshotSchema = z.object({
  page: pageMetaSchema,
  blocks: z.array(builderBlockSchema),
});

export const pageBuilderDraftRowSchema = z.object({
  pageId: z.string(),
  draft: snapshotSchema,
  synced: snapshotSchema,
  isDirty: z.boolean(),
});

export type PageBuilderDraftSnapshot = z.infer<typeof snapshotSchema>;
export type PageBuilderDraftRow = z.infer<typeof pageBuilderDraftRowSchema>;

/** Single localStorage key; rows keyed internally by `pageId`. */
export const PAGE_BUILDER_DRAFT_STORAGE_KEY = 'modules-fm:page-builder-drafts';

export const pageBuilderDraftCollection = createCollection(
  localStorageCollectionOptions({
    id: 'page-builder-drafts',
    storageKey: PAGE_BUILDER_DRAFT_STORAGE_KEY,
    schema: pageBuilderDraftRowSchema,
    getKey: (row) => row.pageId,
  }),
);
