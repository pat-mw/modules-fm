import { z } from 'zod';

/**
 * Config shape for the `link-tree` block.
 *
 * Kept deliberately small for v1: an optional heading plus an ordered
 * list of `{ id, label, url }` items rendered as a vertical stack of
 * anchors. Expansion (icons, per-link colour, click tracking) belongs
 * in a v2 migration.
 *
 * ### Why no `.default(...)` / `.optional()` / `.url()` / `.uuid()`
 *
 * Mirrors `hero/blocks/hero/schema.ts` (see the note there for the
 * full rationale). Zod `.default(...)` and `.optional()` widen the
 * schema's *input* type to include `undefined`, which breaks
 * `BlockDef<TConfig>`'s symmetric `ZodType<TConfig, ZodTypeDef, TConfig>`
 * constraint — the shape on disk is always fully-specified, the
 * "default" concept lives on `defineBlock.default`.
 *
 * `url` is `z.string().max(2048)` rather than `z.string().url()` so
 * the debounced save doesn't reject partial URLs the artist is still
 * typing. Format validation is a soft concern: the Editor can show a
 * warning on blur, and `Render.tsx` renders malformed URLs as plain
 * text instead of broken anchors.
 *
 * `id` is `z.string().min(1)` rather than `z.string().uuid()` because
 * we generate item ids with `nanoid()`, which produces 21-char
 * base-64-like strings, not UUIDs. The id's only job is drag-reorder
 * key stability inside a single block's config.
 */

export const linkItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().max(80),
  url: z.string().max(2048),
});

export const linkTreeConfigSchema = z.object({
  heading: z.string().max(80),
  items: z.array(linkItemSchema).max(20),
});

export type LinkItem = z.infer<typeof linkItemSchema>;
export type LinkTreeConfig = z.infer<typeof linkTreeConfigSchema>;
