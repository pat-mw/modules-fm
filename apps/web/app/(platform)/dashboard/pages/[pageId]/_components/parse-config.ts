import type { ZodType } from 'zod';

/**
 * Best-effort parse for in-progress edits.
 *
 * Block editors are controlled inputs that pass any keystroke straight
 * through `onChange` into the local draft. That means a transient
 * invalid value (e.g. an empty `headline` mid-typing, when the schema
 * requires `min(1)`) lives in state for as long as the user is editing.
 * If render-time code runs `schema.parse(...)` against that, the
 * ZodError throws and crashes the route.
 *
 * The schema's constraints are enforced at *save* time inside
 * `commitPageDraft` on the server — that's where rejection belongs.
 * On the client, render must tolerate in-progress values: the editor
 * keeps showing the user's input, the canvas preview renders whatever
 * fields it can, and nothing crashes.
 *
 * `safeParse` falls back to the raw config (cast to the schema's
 * inferred type) when validation fails. The Editor / Render contracts
 * type their `config` prop as the parsed shape, but in practice both
 * tolerate empty or out-of-range strings — they just render the
 * matching empty/raw output. The cast is the controlled-edit lie we
 * accept here.
 */
export function safeParseBlockConfig<T>(
  schema: ZodType<T>,
  raw: unknown,
): T {
  const result = schema.safeParse(raw);
  return result.success ? result.data : (raw as T);
}
