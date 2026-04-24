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
] as const;

export type ShadcnVarName = (typeof SHADCN_VAR_NAMES)[number];

const SHADCN_VAR_NAME_SET = new Set<string>(SHADCN_VAR_NAMES);

export function isShadcnVarName(name: string): name is ShadcnVarName {
  return SHADCN_VAR_NAME_SET.has(name);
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
  SHADCN_VAR_NAMES as unknown as [ShadcnVarName, ...ShadcnVarName[]],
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

/**
 * Input shape for `tenants.updateTheme`. Accepts the full
 * `{ vars: { light?, dark? } }` tree so one round-trip writes
 * both modes.
 */
export const themeUpdateInputSchema = z.object({
  vars: themeVarsSchema,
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
];

/**
 * Vars that share a single value across both light and dark modes.
 * The editor writes edits to both maps simultaneously for these.
 */
export const MODE_SHARED_VARS: readonly ShadcnVarName[] = [
  'radius',
  'font-sans',
  'font-display',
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
    light?: Partial<Record<ShadcnVarName, string>> | null;
    dark?: Partial<Record<ShadcnVarName, string>> | null;
  } | null;
} | null | undefined;

export type SerializeMode =
  | 'both-media'
  | 'light-only'
  | 'dark-only'
  | 'dark-as-root';

type VarEntry = readonly [ShadcnVarName, string];

function collectEntries(
  map: Partial<Record<ShadcnVarName, string>> | null | undefined,
): VarEntry[] {
  if (!map) return [];
  const entries: VarEntry[] = [];
  for (const name of SHADCN_VAR_NAMES) {
    const value = map[name];
    if (typeof value !== 'string') continue;
    if (!isValidThemeValue(value)) continue;
    entries.push([name, value]);
  }
  // Stable alphabetical order — `SHADCN_VAR_NAMES` is a semantic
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
