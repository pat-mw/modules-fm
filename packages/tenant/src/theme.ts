/**
 * Theme surface — single source of truth for the shadcn CSS variables
 * a tenant can override.
 *
 * Design premise: the theme IS the set of shadcn CSS variables
 * defined in `packages/ui/src/styles/globals.css` and the few
 * typography vars in `tooling/tailwind-config/preset.css`. No custom
 * token layer, no renaming. Partial overrides are the norm — a
 * tenant that only sets `--primary` inherits every other default
 * at render time.
 *
 * This module is client-safe: no `next/*`, no `@modules-fm/db`
 * imports. Editor components in `apps/web` import from it; the
 * tenant layout RSC imports from it too.
 */

import { z } from 'zod';

/* ─── var names ──────────────────────────────────────────────────── */

/**
 * Every shadcn variable a tenant can override. Names match
 * `globals.css` (without the `--` prefix) plus the two font vars
 * from the Tailwind preset. Hand-maintained; a drift-assertion
 * test in `theme.test.ts` keeps this in sync with the CSS file.
 */
export const SHADCN_VAR_NAMES = [
  // radius + surface
  'radius',
  'background',
  'foreground',
  'card',
  'card-foreground',
  'popover',
  'popover-foreground',

  // actions
  'primary',
  'primary-foreground',
  'secondary',
  'secondary-foreground',
  'muted',
  'muted-foreground',
  'accent',
  'accent-foreground',
  'destructive',
  'destructive-foreground',

  // form
  'border',
  'input',
  'ring',

  // data viz
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',

  // sidebar
  'sidebar',
  'sidebar-foreground',
  'sidebar-primary',
  'sidebar-primary-foreground',
  'sidebar-accent',
  'sidebar-accent-foreground',
  'sidebar-border',
  'sidebar-ring',

  // typography (from tooling/tailwind-config/preset.css)
  'font-sans',
  'font-display',
  'font-serif',
  'font-mono',

  // shadow components — drive the 8-step scale via calc()
  // templates in globals.css. The scale entries (--shadow-2xs
  // through --shadow-2xl) stay in ACCEPTED_EXTRA so tweakcn
  // pastes that ship explicit values still round-trip.
  'shadow-x',
  'shadow-y',
  'shadow-blur',
  'shadow-spread',
  'shadow-opacity',
  'shadow-color',

  // spacing + tracking base — single sliders in the Other
  // tab. The other 5 tracking levels (tighter, tight, wide,
  // wider, widest) stay in ACCEPTED_EXTRA so tweakcn pastes
  // round-trip; tracking-normal is the one tenants tune most.
  'spacing',
  'tracking-normal',
] as const;

export type ShadcnVarName = (typeof SHADCN_VAR_NAMES)[number];

const SHADCN_VAR_NAME_SET = new Set<string>(SHADCN_VAR_NAMES);

export function isShadcnVarName(name: string): name is ShadcnVarName {
  return SHADCN_VAR_NAME_SET.has(name);
}

/**
 * Variables we accept on paste / store / serialise but DO NOT
 * surface in the editor UI. Real-world tweakcn / shadcn-studio
 * pastes routinely include the v4 shadow scale, secondary
 * typography slots, the tracking scale, and the spacing token —
 * even though our `<ThemeControlsPanel>` only exposes the curated
 * `SHADCN_VAR_NAMES` set.
 *
 * Accepting them losslessly means a paste from
 * [tweakcn](https://tweakcn.com) round-trips with zero "skipped
 * unknown variable" warnings and every var lands on the
 * `<style>` tag at tenant render time. Whether shadcn primitives
 * actually consume e.g. `--shadow-2xs` is a separate rendering
 * concern (the `@theme inline` block in `globals.css` would need
 * to map them); the storage path is independent and deliberately
 * additive.
 */
export const ACCEPTED_EXTRA_VAR_NAMES = [
  // tracking scale (Tailwind v4 standard) — `tracking-normal` is
  // first-class in `SHADCN_VAR_NAMES`; the other 5 stay here so
  // tweakcn pastes ship through but the editor doesn't surface
  // controls for them.
  'tracking-tighter',
  'tracking-tight',
  'tracking-wide',
  'tracking-wider',
  'tracking-widest',

  // shadow scale (Tailwind v4 standard) — left in ACCEPTED_EXTRA
  // so tweakcn pastes ship through, but the editor doesn't
  // surface controls for them: the calc() templates in
  // globals.css derive the scale from the components.
  'shadow-2xs',
  'shadow-xs',
  'shadow-sm',
  'shadow',
  'shadow-md',
  'shadow-lg',
  'shadow-xl',
  'shadow-2xl',
] as const;

export type AcceptedExtraVarName = (typeof ACCEPTED_EXTRA_VAR_NAMES)[number];

/**
 * Curated editor-exposed names PLUS the extras we accept on paste.
 * Used by the Zod gate, the preset parser, and the serialiser.
 * `ShadcnVarName` is the strict (UI-curated) subset.
 */
export const ACCEPTED_VAR_NAMES = [
  ...SHADCN_VAR_NAMES,
  ...ACCEPTED_EXTRA_VAR_NAMES,
] as const;

export type AcceptedVarName = (typeof ACCEPTED_VAR_NAMES)[number];

const ACCEPTED_VAR_NAME_SET = new Set<string>(ACCEPTED_VAR_NAMES);

export function isAcceptedVarName(name: string): name is AcceptedVarName {
  return ACCEPTED_VAR_NAME_SET.has(name);
}

/* ─── value validation ───────────────────────────────────────────── */

/**
 * Allowed characters in a CSS value we're willing to inline into a
 * server-rendered `<style>` tag. Intentionally loose enough for
 * `oklch(...)`, `rgb(...)`, hex, `calc(...)`, font stacks with
 * quoted family names and fallbacks, and `rem` / `%` suffixes —
 * but strict enough to refuse `<`, `{`, `;`, `@`, backslashes,
 * and other characters that could break out of a declaration.
 *
 * This is belt-and-braces alongside the fact that values are
 * server-computed from a controlled schema; it makes a "bad value
 * in DB" scenario a drop-and-skip rather than a broken page.
 */
const VALUE_REGEX = /^[a-zA-Z0-9 ,.'"()#%/\-\s]+$/;
const MAX_VALUE_LENGTH = 160;

export function isValidThemeValue(raw: string): boolean {
  if (typeof raw !== 'string') return false;
  if (raw.length === 0 || raw.length > MAX_VALUE_LENGTH) return false;
  return VALUE_REGEX.test(raw);
}

/* ─── Zod schema ─────────────────────────────────────────────────── */

const varNameSchema = z.enum(
  ACCEPTED_VAR_NAMES as unknown as [AcceptedVarName, ...AcceptedVarName[]],
);

const valueSchema = z
  .string()
  .min(1)
  .max(MAX_VALUE_LENGTH)
  .regex(VALUE_REGEX, 'Contains characters not permitted in a CSS value');

const varMapSchema = z.record(varNameSchema, valueSchema).optional();

/**
 * Validator for `TenantTheme.vars`. Partial on both axes: the
 * `light` and `dark` keys are each optional, and every variable
 * inside each map is optional. Unknown var names are rejected.
 */
export const themeVarsSchema = z
  .object({
    light: varMapSchema,
    dark: varMapSchema,
  })
  .optional();

/** Which scheme the live tenant site renders unconditionally. */
export const themeDefaultModeSchema = z.enum(['light', 'dark']);
export type ThemeDefaultMode = z.infer<typeof themeDefaultModeSchema>;

/**
 * Input shape for `tenants.updateTheme`. Accepts the full
 * `{ vars: { light?, dark? } }` tree so one round-trip writes
 * both modes. `defaultMode` records which scheme the live site
 * renders; absent on call → treated as `'light'` at write time.
 * `userToggleable` opts the tenant into runtime visitor mode
 * toggling — when true, the public layout emits both modes' CSS
 * and the `next-themes` provider flips `<html>.dark` at runtime.
 * Scoping in `scratchpads/dashboard-theme-updates/update_04.md`.
 */
export const themeUpdateInputSchema = z.object({
  vars: themeVarsSchema,
  defaultMode: themeDefaultModeSchema.optional(),
  userToggleable: z.boolean().optional(),
});

export type ThemeVars = z.infer<typeof themeVarsSchema>;
export type ThemeUpdateInput = z.infer<typeof themeUpdateInputSchema>;

/* ─── shadcn defaults (kept in sync with globals.css) ────────────── */

/**
 * Light-mode default values from `packages/ui/src/styles/globals.css`.
 * Editor uses these as placeholders so "reset" and "no override"
 * render identically to what the tenant site actually shows.
 *
 * Drift check in `theme.test.ts` reads globals.css and compares.
 */
export const SHADCN_LIGHT_DEFAULTS: Record<ShadcnVarName, string> = {
  radius: '0.625rem',

  background: 'oklch(1 0 0)',
  foreground: 'oklch(0.145 0 0)',
  card: 'oklch(1 0 0)',
  'card-foreground': 'oklch(0.145 0 0)',
  popover: 'oklch(1 0 0)',
  'popover-foreground': 'oklch(0.145 0 0)',

  primary: 'oklch(0.205 0 0)',
  'primary-foreground': 'oklch(0.985 0 0)',
  secondary: 'oklch(0.97 0 0)',
  'secondary-foreground': 'oklch(0.205 0 0)',
  muted: 'oklch(0.97 0 0)',
  'muted-foreground': 'oklch(0.556 0 0)',
  accent: 'oklch(0.97 0 0)',
  'accent-foreground': 'oklch(0.205 0 0)',
  destructive: 'oklch(0.577 0.245 27.325)',
  'destructive-foreground': 'oklch(0.985 0 0)',

  border: 'oklch(0.922 0 0)',
  input: 'oklch(0.922 0 0)',
  ring: 'oklch(0.708 0 0)',

  'chart-1': 'oklch(0.646 0.222 41.116)',
  'chart-2': 'oklch(0.6 0.118 184.704)',
  'chart-3': 'oklch(0.398 0.07 227.392)',
  'chart-4': 'oklch(0.828 0.189 84.429)',
  'chart-5': 'oklch(0.769 0.188 70.08)',

  sidebar: 'oklch(0.985 0 0)',
  'sidebar-foreground': 'oklch(0.145 0 0)',
  'sidebar-primary': 'oklch(0.205 0 0)',
  'sidebar-primary-foreground': 'oklch(0.985 0 0)',
  'sidebar-accent': 'oklch(0.97 0 0)',
  'sidebar-accent-foreground': 'oklch(0.205 0 0)',
  'sidebar-border': 'oklch(0.922 0 0)',
  'sidebar-ring': 'oklch(0.708 0 0)',

  'font-sans': '"Inter", ui-sans-serif, system-ui, sans-serif',
  'font-display': '"Inter", ui-sans-serif, system-ui, sans-serif',
  'font-serif': '"Lora", ui-serif, Georgia, serif',
  'font-mono': '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',

  'shadow-x': '0px',
  'shadow-y': '1px',
  'shadow-blur': '3px',
  'shadow-spread': '0px',
  'shadow-opacity': '0.1',
  'shadow-color': 'oklch(0 0 0)',

  spacing: '0.25rem',
  'tracking-normal': '0em',
};

export const SHADCN_DARK_DEFAULTS: Record<ShadcnVarName, string> = {
  radius: '0.625rem',

  background: 'oklch(0.145 0 0)',
  foreground: 'oklch(0.985 0 0)',
  card: 'oklch(0.205 0 0)',
  'card-foreground': 'oklch(0.985 0 0)',
  popover: 'oklch(0.205 0 0)',
  'popover-foreground': 'oklch(0.985 0 0)',

  primary: 'oklch(0.922 0 0)',
  'primary-foreground': 'oklch(0.205 0 0)',
  secondary: 'oklch(0.269 0 0)',
  'secondary-foreground': 'oklch(0.985 0 0)',
  muted: 'oklch(0.269 0 0)',
  'muted-foreground': 'oklch(0.708 0 0)',
  accent: 'oklch(0.269 0 0)',
  'accent-foreground': 'oklch(0.985 0 0)',
  destructive: 'oklch(0.704 0.191 22.216)',
  'destructive-foreground': 'oklch(0.985 0 0)',

  border: 'oklch(1 0 0 / 10%)',
  input: 'oklch(1 0 0 / 15%)',
  ring: 'oklch(0.556 0 0)',

  'chart-1': 'oklch(0.488 0.243 264.376)',
  'chart-2': 'oklch(0.696 0.17 162.48)',
  'chart-3': 'oklch(0.769 0.188 70.08)',
  'chart-4': 'oklch(0.627 0.265 303.9)',
  'chart-5': 'oklch(0.645 0.246 16.439)',

  sidebar: 'oklch(0.205 0 0)',
  'sidebar-foreground': 'oklch(0.985 0 0)',
  'sidebar-primary': 'oklch(0.488 0.243 264.376)',
  'sidebar-primary-foreground': 'oklch(0.985 0 0)',
  'sidebar-accent': 'oklch(0.269 0 0)',
  'sidebar-accent-foreground': 'oklch(0.985 0 0)',
  'sidebar-border': 'oklch(1 0 0 / 10%)',
  'sidebar-ring': 'oklch(0.556 0 0)',

  'font-sans': '"Inter", ui-sans-serif, system-ui, sans-serif',
  'font-display': '"Inter", ui-sans-serif, system-ui, sans-serif',
  'font-serif': '"Lora", ui-serif, Georgia, serif',
  'font-mono': '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',

  'shadow-x': '0px',
  'shadow-y': '1px',
  'shadow-blur': '3px',
  'shadow-spread': '0px',
  'shadow-opacity': '0.1',
  'shadow-color': 'oklch(0 0 0)',

  spacing: '0.25rem',
  'tracking-normal': '0em',
};

export const SHADCN_DEFAULTS = {
  light: SHADCN_LIGHT_DEFAULTS,
  dark: SHADCN_DARK_DEFAULTS,
} as const;

/* ─── editor groupings ───────────────────────────────────────────── */

/**
 * How the editor renders variables into sections. Non-exhaustive —
 * any var not listed here falls through to a generic "Other" group
 * (the editor handles that without needing a registry entry).
 */
export const THEME_VAR_GROUPS: readonly {
  label: string;
  vars: readonly ShadcnVarName[];
}[] = [
  {
    label: 'Surface',
    vars: [
      'background',
      'foreground',
      'card',
      'card-foreground',
      'popover',
      'popover-foreground',
      'muted',
      'muted-foreground',
      'border',
      'input',
    ],
  },
  {
    label: 'Actions',
    vars: [
      'primary',
      'primary-foreground',
      'secondary',
      'secondary-foreground',
      'accent',
      'accent-foreground',
      'destructive',
      'destructive-foreground',
      'ring',
    ],
  },
  {
    label: 'Data viz',
    vars: ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5'],
  },
  {
    label: 'Sidebar',
    vars: [
      'sidebar',
      'sidebar-foreground',
      'sidebar-primary',
      'sidebar-primary-foreground',
      'sidebar-accent',
      'sidebar-accent-foreground',
      'sidebar-border',
      'sidebar-ring',
    ],
  },
  {
    label: 'Radius',
    vars: ['radius'],
  },
];

/**
 * Variables NOT rendered by the generic
 * `<ThemeControlsPanel>` — surfaced by a dedicated editor card
 * instead. Fonts live in `FontPickerCard` (curated Google Fonts
 * combobox + free-text fallback); keeping them out of the
 * generic grid avoids duplicate controls in the UI.
 */
export const SPECIAL_CARD_VARS: readonly ShadcnVarName[] = [
  'font-sans',
  'font-display',
  'font-serif',
  'font-mono',
];

/**
 * Vars that share a single value across both light and dark modes.
 * The editor writes edits to both maps simultaneously for these.
 */
export const MODE_SHARED_VARS: readonly ShadcnVarName[] = [
  'radius',
  'font-sans',
  'font-display',
  'font-serif',
  'font-mono',

  // shadow components — typically the same across modes; the
  // editor exposes a single set of sliders that writes both.
  'shadow-x',
  'shadow-y',
  'shadow-blur',
  'shadow-spread',
  'shadow-opacity',
  'shadow-color',

  // spacing + tracking base — single sliders. Same for both modes.
  'spacing',
  'tracking-normal',
];

export const MODE_SHARED_VAR_SET = new Set<ShadcnVarName>(MODE_SHARED_VARS);

/* ─── serialiser ─────────────────────────────────────────────────── */

/**
 * Minimal shape we accept for serialisation. Importers pass
 * `TenantTheme` straight through; the serialiser doesn't care
 * about the DB schema type directly so this stays decoupled.
 */
export type SerializableTheme = {
  vars?: {
    light?: Partial<Record<AcceptedVarName, string>> | null;
    dark?: Partial<Record<AcceptedVarName, string>> | null;
  } | null;
  defaultMode?: ThemeDefaultMode | null;
  userToggleable?: boolean | null;
} | null | undefined;

export type SerializeMode =
  | 'both-media'
  | 'light-only'
  | 'dark-only'
  | 'dark-as-root';

type VarEntry = readonly [AcceptedVarName, string];

function collectEntries(
  map: Partial<Record<AcceptedVarName, string>> | null | undefined,
): VarEntry[] {
  if (!map) return [];
  const entries: VarEntry[] = [];
  for (const name of ACCEPTED_VAR_NAMES) {
    const value = map[name];
    if (typeof value !== 'string') continue;
    if (!isValidThemeValue(value)) continue;
    entries.push([name, value]);
  }
  // Stable alphabetical order — `ACCEPTED_VAR_NAMES` is a semantic
  // ordering, not alphabetical. Sort explicitly for deterministic
  // output so hashes / cache keys match across runs.
  return entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function formatBlock(scope: string, entries: VarEntry[]): string {
  if (entries.length === 0) return '';
  const decls = entries.map(([name, value]) => `--${name}:${value};`).join('');
  return `${scope}{${decls}}`;
}

/**
 * Render a tenant theme into a single CSS string suitable for an
 * inline `<style>` tag.
 *
 * - `both-media` (default, production): emits
 *   `:root { light-vars } @media (prefers-color-scheme: dark) { :root { dark-vars } }`.
 * - `light-only` / `dark-only`: emits only the requested scheme,
 *   under `scope` with no media wrapper. Used by the editor's
 *   live preview when a specific mode is active.
 * - `dark-as-root`: emits dark vars under `scope` without the
 *   media wrapper — used when the preview iframe applies the
 *   `.dark` class explicitly and needs the dark overrides
 *   unconditionally.
 */
export function serializeThemeToCss(
  theme: SerializableTheme,
  opts?: { scope?: string; mode?: SerializeMode },
): string {
  const scope = opts?.scope ?? ':root';
  const mode = opts?.mode ?? 'both-media';

  const light = collectEntries(theme?.vars?.light);
  const dark = collectEntries(theme?.vars?.dark);

  switch (mode) {
    case 'light-only':
      return formatBlock(scope, light);
    case 'dark-only':
      return formatBlock(scope, dark);
    case 'dark-as-root':
      return formatBlock(scope, dark);
    case 'both-media':
    default: {
      const lightBlock = formatBlock(scope, light);
      const darkBlock = formatBlock(scope, dark);
      if (!lightBlock && !darkBlock) return '';
      if (!darkBlock) return lightBlock;
      const mediaWrapped = `@media (prefers-color-scheme:dark){${darkBlock}}`;
      return `${lightBlock}${mediaWrapped}`;
    }
  }
}

/**
 * Produce a stable hash-able key for cache / memo purposes.
 */
export function serializeThemeToCanonicalJson(theme: SerializableTheme): string {
  const out = { light: {} as Record<string, string>, dark: {} as Record<string, string> };
  for (const [name, value] of collectEntries(theme?.vars?.light)) {
    out.light[name] = value;
  }
  for (const [name, value] of collectEntries(theme?.vars?.dark)) {
    out.dark[name] = value;
  }
  return JSON.stringify(out);
}

/* ─── preset paste parser ────────────────────────────────────────── */

type ParsedVarMap = Partial<Record<AcceptedVarName, string>>;

export type ParseThemePresetResult =
  | {
      ok: true;
      vars: { light?: ParsedVarMap; dark?: ParsedVarMap };
      warnings: string[];
    }
  | { ok: false; error: string };

/**
 * Parse a pasted theme preset into the editor's var-map shape.
 *
 * Accepts:
 *   1. **shadcn registry JSON** — the canonical format from
 *      `/create`, tweakcn, shadcn studio, etc.:
 *      `{ "$schema": "…", "type": "registry:theme",
 *        "cssVars": { "light": { "primary": "oklch(…)", … },
 *                     "dark":  { … } } }`.
 *   2. **Bare `{ light, dark }` JSON** — some third-party tools
 *      emit the inner shape without the registry wrapper.
 *   3. **Raw CSS** — a `:root { --foo: …; }` block (light) plus
 *      optionally a `.dark { … }` block OR a
 *      `@media (prefers-color-scheme: dark) { :root { … } }`
 *      wrapper (dark).
 *
 * Normalises keys (strip leading `--`, lowercase), drops
 * unknown var names with a warning, validates values through
 * the same regex the Zod schema uses, and caps the output size.
 * Pure-function, no DOM / network.
 */
export function parseThemePreset(raw: string): ParseThemePresetResult {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return { ok: false, error: 'Paste a theme — the input is empty.' };
  }

  const warnings: string[] = [];

  // 1. JSON fast path.
  const jsonParsed = tryJsonParse(raw);
  if (jsonParsed !== undefined) {
    const source = extractJsonVarMaps(jsonParsed);
    if (source === null) {
      return {
        ok: false,
        error:
          'JSON didn\'t contain a `cssVars` or `{ light, dark }` block. Check the format from shadcn/create or tweakcn.',
      };
    }
    return finishParse(source.light, source.dark, warnings);
  }

  // 2. CSS fast path.
  const light = extractCssBlock(raw, CSS_ROOT_RE);
  const dark =
    extractCssBlock(raw, CSS_DARK_CLASS_RE) ??
    extractCssBlock(raw, CSS_DARK_MEDIA_RE);

  if (!light && !dark) {
    return {
      ok: false,
      error:
        'Couldn\'t find a :root { … } or .dark { … } block. Paste the CSS from your theme generator, or the JSON registry format.',
    };
  }

  const lightDecls = light ? parseDeclarations(light) : undefined;
  const darkDecls = dark ? parseDeclarations(dark) : undefined;

  return finishParse(lightDecls, darkDecls, warnings);
}

const MAX_TOTAL_KEYS = ACCEPTED_VAR_NAMES.length * 2;

function finishParse(
  lightInput: Record<string, unknown> | undefined,
  darkInput: Record<string, unknown> | undefined,
  warnings: string[],
): ParseThemePresetResult {
  const { map: lightMap, warnings: lightW } = normaliseMap(lightInput, 'light');
  const { map: darkMap, warnings: darkW } = normaliseMap(darkInput, 'dark');

  const allWarnings = [...warnings, ...lightW, ...darkW];
  const totalKeys = Object.keys(lightMap).length + Object.keys(darkMap).length;

  if (totalKeys === 0) {
    return {
      ok: false,
      error:
        'No recognised shadcn variables in that paste. Supported names live in ~/packages/tenant/src/theme.ts.',
    };
  }

  if (totalKeys > MAX_TOTAL_KEYS) {
    return {
      ok: false,
      error: `Too many variables (${totalKeys}) — theme presets top out at ${MAX_TOTAL_KEYS}.`,
    };
  }

  const out: { light?: ParsedVarMap; dark?: ParsedVarMap } = {};
  if (Object.keys(lightMap).length > 0) out.light = lightMap;
  if (Object.keys(darkMap).length > 0) out.dark = darkMap;

  return { ok: true, vars: out, warnings: allWarnings };
}

function normaliseMap(
  source: Record<string, unknown> | undefined,
  scheme: 'light' | 'dark',
): { map: ParsedVarMap; warnings: string[] } {
  const map: ParsedVarMap = {};
  const warnings: string[] = [];
  if (!source) return { map, warnings };

  for (const [rawKey, rawValue] of Object.entries(source)) {
    // Strip the `--` prefix if present so both `--primary` and
    // `primary` map to the same canonical name.
    const key = rawKey.replace(/^--/, '').toLowerCase();
    if (!isAcceptedVarName(key)) {
      warnings.push(`${scheme}: skipped unknown variable \`${rawKey}\``);
      continue;
    }
    if (typeof rawValue !== 'string') {
      warnings.push(`${scheme}: skipped non-string value for \`${key}\``);
      continue;
    }
    const value = rawValue.trim();
    if (!isValidThemeValue(value)) {
      warnings.push(
        `${scheme}: skipped invalid CSS value for \`${key}\` (failed safety check)`,
      );
      continue;
    }
    map[key] = value;
  }

  return { map, warnings };
}

function tryJsonParse(raw: string): unknown | undefined {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return undefined;
  try {
    return JSON.parse(trimmed);
  } catch {
    return undefined;
  }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function extractJsonVarMaps(value: unknown): {
  light: Record<string, unknown> | undefined;
  dark: Record<string, unknown> | undefined;
} | null {
  if (!isPlainObject(value)) return null;

  // Registry shape: { cssVars: { light, dark } }
  const cssVars = value['cssVars'];
  if (isPlainObject(cssVars)) {
    const light = cssVars['light'];
    const dark = cssVars['dark'];
    if (isPlainObject(light) || isPlainObject(dark)) {
      return {
        light: isPlainObject(light) ? light : undefined,
        dark: isPlainObject(dark) ? dark : undefined,
      };
    }
  }

  // Bare shape: { light, dark }
  const light = value['light'];
  const dark = value['dark'];
  if (isPlainObject(light) || isPlainObject(dark)) {
    return {
      light: isPlainObject(light) ? light : undefined,
      dark: isPlainObject(dark) ? dark : undefined,
    };
  }

  return null;
}

// CSS extraction regexes. We extract the INNER content of the
// block so `parseDeclarations` gets a clean list of `--name: value`
// pairs to iterate. `[\s\S]*?` is lazy so nested braces (unlikely
// in a CSS var declaration but possible in a `calc()` ) don't
// grab the closing `}` of an enclosing block.
const CSS_ROOT_RE = /:root\s*\{([\s\S]*?)\}/;
const CSS_DARK_CLASS_RE = /\.dark\s*\{([\s\S]*?)\}/;
const CSS_DARK_MEDIA_RE =
  /@media\s*\([^)]*prefers-color-scheme\s*:\s*dark[^)]*\)\s*\{\s*(?::root|\.dark)?\s*\{([\s\S]*?)\}/;

function extractCssBlock(
  source: string,
  re: RegExp,
): string | undefined {
  const match = source.match(re);
  return match ? match[1] : undefined;
}

function parseDeclarations(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /--([a-z0-9-]+)\s*:\s*([^;]+?)\s*(?:;|$)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    const key = m[1]!.trim().toLowerCase();
    out[key] = m[2]!.trim();
  }
  return out;
}
