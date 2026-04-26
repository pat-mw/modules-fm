/**
 * Font surface for the theme editor.
 *
 * Shadcn themes (via `/create`, tweakcn, shadcn studio, etc.)
 * treat `--font-sans` and `--font-display` as first-class preset
 * vars. Per-tenant fonts are stored in the same
 * `TenantTheme.vars.light.font-*` / `vars.dark.font-*` map the
 * rest of the editor uses — fonts are shared across modes, so
 * the editor writes to both. This module provides:
 *
 *   1. A curated list of Google Fonts families.
 *   2. `parseFontFamily` to pull the primary family name out of a
 *      CSS `font-family` value.
 *   3. `extractFontFamilies` to walk a theme and collect every
 *      Google-loadable primary family.
 *   4. `googleFontsHref` to build the CDN link the tenant layout
 *      emits alongside the `<style>` tag.
 *
 * Pure-function module. No `next/*` or `@modules-fm/db` imports;
 * client and server components both consume it.
 */

import type { SerializableTheme } from './theme';

export type FontCategory =
  | 'sans-serif'
  | 'serif'
  | 'monospace'
  | 'display'
  | 'handwriting';

export type CuratedFont = {
  /** Google Fonts family name, exactly as the CDN expects it. */
  family: string;
  /** Human-readable label for the combobox. Usually matches `family`. */
  label: string;
  /** Grouping in the combobox. */
  category: FontCategory;
  /**
   * The full CSS `font-family` stack the editor writes into
   * `theme.vars.*.font-*`. First name is quoted, then generic
   * fallbacks appropriate to the category. What the artist
   * picks is what ends up in the injected `<style>`.
   */
  stack: string;
};

const SANS: readonly CuratedFont[] = [
  { family: 'Inter', label: 'Inter', category: 'sans-serif', stack: '"Inter", ui-sans-serif, system-ui, sans-serif' },
  { family: 'Geist', label: 'Geist', category: 'sans-serif', stack: '"Geist", ui-sans-serif, system-ui, sans-serif' },
  { family: 'DM Sans', label: 'DM Sans', category: 'sans-serif', stack: '"DM Sans", ui-sans-serif, system-ui, sans-serif' },
  { family: 'Space Grotesk', label: 'Space Grotesk', category: 'sans-serif', stack: '"Space Grotesk", ui-sans-serif, system-ui, sans-serif' },
  { family: 'IBM Plex Sans', label: 'IBM Plex Sans', category: 'sans-serif', stack: '"IBM Plex Sans", ui-sans-serif, system-ui, sans-serif' },
  { family: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans', category: 'sans-serif', stack: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif' },
  { family: 'Manrope', label: 'Manrope', category: 'sans-serif', stack: '"Manrope", ui-sans-serif, system-ui, sans-serif' },
  { family: 'Outfit', label: 'Outfit', category: 'sans-serif', stack: '"Outfit", ui-sans-serif, system-ui, sans-serif' },
  { family: 'Work Sans', label: 'Work Sans', category: 'sans-serif', stack: '"Work Sans", ui-sans-serif, system-ui, sans-serif' },
  { family: 'Poppins', label: 'Poppins', category: 'sans-serif', stack: '"Poppins", ui-sans-serif, system-ui, sans-serif' },
  { family: 'Montserrat', label: 'Montserrat', category: 'sans-serif', stack: '"Montserrat", ui-sans-serif, system-ui, sans-serif' },
  { family: 'Nunito', label: 'Nunito', category: 'sans-serif', stack: '"Nunito", ui-sans-serif, system-ui, sans-serif' },
  { family: 'Raleway', label: 'Raleway', category: 'sans-serif', stack: '"Raleway", ui-sans-serif, system-ui, sans-serif' },
  { family: 'Source Sans 3', label: 'Source Sans 3', category: 'sans-serif', stack: '"Source Sans 3", ui-sans-serif, system-ui, sans-serif' },
  { family: 'Figtree', label: 'Figtree', category: 'sans-serif', stack: '"Figtree", ui-sans-serif, system-ui, sans-serif' },
  { family: 'Onest', label: 'Onest', category: 'sans-serif', stack: '"Onest", ui-sans-serif, system-ui, sans-serif' },
];

const SERIF: readonly CuratedFont[] = [
  { family: 'Fraunces', label: 'Fraunces', category: 'serif', stack: '"Fraunces", ui-serif, Georgia, serif' },
  { family: 'Playfair Display', label: 'Playfair Display', category: 'serif', stack: '"Playfair Display", ui-serif, Georgia, serif' },
  { family: 'Lora', label: 'Lora', category: 'serif', stack: '"Lora", ui-serif, Georgia, serif' },
  { family: 'Merriweather', label: 'Merriweather', category: 'serif', stack: '"Merriweather", ui-serif, Georgia, serif' },
];

const DISPLAY: readonly CuratedFont[] = [
  { family: 'Bricolage Grotesque', label: 'Bricolage Grotesque', category: 'display', stack: '"Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif' },
  { family: 'Oswald', label: 'Oswald', category: 'display', stack: '"Oswald", ui-sans-serif, system-ui, sans-serif' },
];

const MONO: readonly CuratedFont[] = [
  { family: 'Geist Mono', label: 'Geist Mono', category: 'monospace', stack: '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace' },
  { family: 'JetBrains Mono', label: 'JetBrains Mono', category: 'monospace', stack: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace' },
  { family: 'IBM Plex Mono', label: 'IBM Plex Mono', category: 'monospace', stack: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace' },
];

export const CURATED_GOOGLE_FONTS: readonly CuratedFont[] = [
  ...SANS,
  ...SERIF,
  ...DISPLAY,
  ...MONO,
];

export const CURATED_GOOGLE_FONTS_BY_CATEGORY: Record<
  FontCategory,
  readonly CuratedFont[]
> = {
  'sans-serif': SANS,
  serif: SERIF,
  display: DISPLAY,
  monospace: MONO,
  handwriting: [],
};

const CURATED_FAMILY_SET = new Set(CURATED_GOOGLE_FONTS.map((f) => f.family));

export function isCuratedFamily(name: string): boolean {
  return CURATED_FAMILY_SET.has(name);
}

export function findCuratedByFamily(name: string): CuratedFont | undefined {
  return CURATED_GOOGLE_FONTS.find((f) => f.family === name);
}

/**
 * Build a CSS `font-family` stack for a non-curated Google family.
 * The stack mirrors the curated entries' shape — quoted family
 * name first, then generic fallbacks appropriate to the category.
 *
 * `display` falls back to `sans-serif`-like generics by heuristic:
 * Google's `display` is a taxonomy bucket containing both serif
 * and sans display faces, so a perfect stack-mapping isn't
 * possible without per-family inspection. Acceptable for v1
 * because the CDN serves the actual face correctly; the fallback
 * only matters if the font fails to load.
 */
export function buildFontStack(family: string, category: FontCategory): string {
  const quoted = `"${family.replace(/"/g, '\\"')}"`;
  switch (category) {
    case 'serif':
      return `${quoted}, ui-serif, Georgia, serif`;
    case 'monospace':
      return `${quoted}, ui-monospace, SFMono-Regular, Menlo, monospace`;
    case 'handwriting':
      return `${quoted}, cursive`;
    case 'display':
      return `${quoted}, system-ui, sans-serif`;
    case 'sans-serif':
    default:
      return `${quoted}, ui-sans-serif, system-ui, sans-serif`;
  }
}

/* ─── parsing ────────────────────────────────────────────────────── */

const GENERIC_FAMILIES = new Set([
  'sans-serif',
  'serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-sans-serif',
  'ui-serif',
  'ui-monospace',
  'ui-rounded',
  'math',
  'inherit',
  'initial',
  'unset',
  'revert',
]);

/**
 * Pull the primary family out of a CSS `font-family` value. Picks
 * the FIRST non-generic name, so `"Inter", ui-sans-serif,
 * system-ui, sans-serif` → `Inter`. A value consisting only of
 * generics returns `{ primary: null }` — there's nothing to load.
 *
 * Tolerant of double-quoted, single-quoted, and unquoted family
 * names (`"Plus Jakarta Sans"`, `'Fraunces'`, `Inter`). Rejects
 * CSS values that can't be split meaningfully.
 */
export function parseFontFamily(value: string): { primary: string | null } {
  if (typeof value !== 'string' || value.length === 0) return { primary: null };
  const parts = value
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  for (const part of parts) {
    const name = stripQuotes(part);
    if (!name) continue;
    if (GENERIC_FAMILIES.has(name.toLowerCase())) continue;
    return { primary: name };
  }
  return { primary: null };
}

function stripQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return trimmed.slice(1, -1).trim();
    }
  }
  return trimmed;
}

/* ─── extraction + URL building ──────────────────────────────────── */

const FONT_VAR_NAMES = [
  'font-sans',
  'font-display',
  'font-serif',
  'font-mono',
] as const;

/**
 * Collect every primary family referenced by the theme's font
 * vars, deduped. Unreferenced vars, vars with only generic
 * fallbacks, and malformed values are filtered out — anything in
 * the return array is safe to pass to `googleFontsHref`.
 */
export function extractFontFamilies(theme: SerializableTheme): string[] {
  const out = new Set<string>();
  const vars = theme?.vars;
  if (!vars) return [];
  for (const scheme of ['light', 'dark'] as const) {
    const map = vars[scheme];
    if (!map) continue;
    for (const name of FONT_VAR_NAMES) {
      const raw = map[name];
      if (typeof raw !== 'string') continue;
      const { primary } = parseFontFamily(raw);
      if (primary) out.add(primary);
    }
  }
  return Array.from(out);
}

const FAMILIES_URL_CAP = 5;

/**
 * Build a single consolidated `fonts.googleapis.com/css2` URL
 * for a list of family names. Returns `null` when there's
 * nothing to request. Caps at 5 families to keep the URL + CSS
 * response compact (real themes reference 1–2 at most; the cap
 * is belt-and-braces for the pathological preset-paste case).
 *
 * Weight axis is `400;500;600;700` for every family — covers
 * every shadcn primitive's font-weight needs. `display=swap`
 * so the browser renders the fallback stack while the Google
 * file is in flight, then swaps when it arrives.
 */
export function googleFontsHref(families: readonly string[]): string | null {
  const cleaned = Array.from(
    new Set(
      families
        .map((f) => f.trim())
        .filter((f) => f.length > 0 && f.length < 64),
    ),
  ).slice(0, FAMILIES_URL_CAP);
  if (cleaned.length === 0) return null;

  const params = cleaned.map(
    (family) =>
      `family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@400;500;600;700`,
  );
  return `https://fonts.googleapis.com/css2?${params.join('&')}&display=swap`;
}
