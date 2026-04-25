/**
 * Pure codegen for `packages/tenant/src/google-fonts.ts`. No side
 * effects — returns the file body as a string. Shared between:
 *
 *   - `scripts/refresh-google-fonts.ts` — fetches Google's metadata,
 *     formats with this helper, writes to disk
 *   - `scripts/check-fonts-drift.ts` — re-formats the committed
 *     `ALL_GOOGLE_FONTS` data through this helper and compares
 *     against the committed file body, catching hand-edits and
 *     formatter drift in CI
 *
 * The drift check is intentionally OFFLINE — it does not re-fetch
 * from Google. Re-fetching in CI would fail every time Google
 * adds a new font (which is most weeks), creating churn. The
 * snapshot is updated manually via `pnpm fonts:refresh` and
 * committed; CI just verifies the committed file is internally
 * consistent.
 */

import type { GoogleFont } from '../src/google-fonts';

/**
 * Build the body of `packages/tenant/src/google-fonts.ts` from a
 * list of fonts. Caller is responsible for sorting (the refresh
 * script sorts; the drift check trusts the committed order).
 */
export function formatGoogleFontsFile(fonts: readonly GoogleFont[]): string {
  return `/**
 * AUTO-GENERATED — do not edit by hand.
 *
 * Run \`pnpm --filter @modules-fm/tenant fonts:refresh\` to
 * regenerate from \`https://fonts.google.com/metadata/fonts\`.
 *
 * The full Google Fonts catalogue, alphabetised. Bundled into
 * the dashboard's font-picker route only — the tenant render
 * path imports from \`@modules-fm/tenant/fonts\`, which doesn't
 * pull this file. Keep that boundary intact.
 */

export type GoogleFontCategory =
  | 'sans-serif'
  | 'serif'
  | 'display'
  | 'monospace'
  | 'handwriting';

export interface GoogleFont {
  readonly family: string;
  readonly category: GoogleFontCategory;
}

export const ALL_GOOGLE_FONTS: readonly GoogleFont[] = ${JSON.stringify(fonts, null, 2)};
`;
}
