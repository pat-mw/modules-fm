/**
 * Identity helpers that improve type inference for module authors.
 *
 * Both functions are runtime `(x) => x` — they only exist so the compiler
 * pins the caller's literal shape against `BlockDef<TConfig>` /
 * `ModuleExport<TSettings>`. Without them, a plain object literal in
 * `packages/modules/src/<slug>/index.ts` would either require an
 * explicit `satisfies ModuleExport` clause at every declaration site, or
 * widen types (e.g. `align: 'center'` becomes `string` unless the
 * object is const-asserted).
 *
 * The `<TConfig>` generic on `defineBlock` flows from the caller's
 * `schema: ZodType<TConfig>` through to `default`, `Render`, and
 * `Editor`, so a consumer writing:
 *
 *   defineBlock({
 *     slug: 'hero',
 *     name: 'Hero',
 *     schema: z.object({ title: z.string() }),
 *     default: { title: 'Welcome' },          // ← typechecked
 *     Render: ({ config }) => <h1>{config.title}</h1>,  // ← config: { title: string }
 *     Editor: ({ config, onChange }) => …,
 *   })
 *
 * gets precise inference without any explicit annotation.
 */

import type { BlockDef, ModuleExport } from './types';

/**
 * Register one block. Returns the input unchanged at runtime; narrow
 * inference via the `TConfig` generic is the entire point.
 */
export function defineBlock<TConfig>(
  def: BlockDef<TConfig>,
): BlockDef<TConfig> {
  return def;
}

/**
 * Register a module. Returns the input unchanged. The `TSettings`
 * generic flows from `settingsSchema` for modules that declare per-tenant
 * settings; block-only modules can omit it entirely.
 */
export function defineModule<TSettings = unknown>(
  mod: ModuleExport<TSettings>,
): ModuleExport<TSettings> {
  return mod;
}
