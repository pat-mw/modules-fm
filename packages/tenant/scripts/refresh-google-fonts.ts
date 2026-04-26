/**
 * Refresh `packages/tenant/src/google-fonts.ts` from Google's
 * public metadata endpoint.
 *
 *   pnpm --filter @modules-fm/tenant fonts:refresh
 *   # (or `pnpm fonts:refresh` from the tenant package dir)
 *
 * The endpoint at `https://fonts.google.com/metadata/fonts` is what
 * the Google Fonts website itself uses. No API key required, no
 * rate-limit drama for the once-every-few-months refresh cadence
 * we run this at. Not wired into CI — the snapshot is committed,
 * and only needs regenerating when Google adds/renames families.
 *
 * Defensive posture:
 *   - Zod-parse the response so a schema drift fails the script
 *     instead of silently corrupting the snapshot.
 *   - Verify every `CURATED_GOOGLE_FONTS` family is present in the
 *     response. A rename (e.g. `Source Sans Pro` → `Source Sans 3`)
 *     hard-fails so the curated list can be updated alongside.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

import { CURATED_GOOGLE_FONTS } from '../src/fonts';
import { formatGoogleFontsFile } from './google-fonts-codegen';

const ENDPOINT = 'https://fonts.google.com/metadata/fonts';

const GoogleCategorySchema = z.enum([
  'Sans Serif',
  'Serif',
  'Display',
  'Monospace',
  'Handwriting',
]);

const GoogleFamilySchema = z.object({
  family: z.string().min(1),
  category: GoogleCategorySchema,
});

const ResponseSchema = z.object({
  familyMetadataList: z.array(GoogleFamilySchema.passthrough()),
});

const CATEGORY_MAP: Record<
  z.infer<typeof GoogleCategorySchema>,
  'sans-serif' | 'serif' | 'display' | 'monospace' | 'handwriting'
> = {
  'Sans Serif': 'sans-serif',
  Serif: 'serif',
  Display: 'display',
  Monospace: 'monospace',
  Handwriting: 'handwriting',
};

async function main(): Promise<void> {
  process.stdout.write(`Fetching ${ENDPOINT}…\n`);
  const response = await fetch(ENDPOINT, {
    headers: { accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(
      `Google Fonts metadata fetch failed: ${response.status} ${response.statusText}`,
    );
  }

  // The endpoint returns plain JSON for this path — some Google
  // endpoints prefix `)]}'` for XSSI defense, but this one doesn't.
  // Defensive strip in case that changes.
  const raw = await response.text();
  const stripped = raw.startsWith(`)]}'`) ? raw.slice(4) : raw;
  const json = JSON.parse(stripped);

  const parsed = ResponseSchema.parse(json);
  const fonts = parsed.familyMetadataList
    .map((entry) => ({
      family: entry.family,
      category: CATEGORY_MAP[entry.category],
    }))
    .sort((a, b) => a.family.localeCompare(b.family));

  // Curated drift check: every curated family must exist in the
  // refreshed snapshot. If Google renames a family, the curated
  // list needs updating in lockstep — fail loudly here so we
  // don't ship a stale snapshot.
  const allFamilies = new Set(fonts.map((f) => f.family));
  const missing: string[] = [];
  for (const curated of CURATED_GOOGLE_FONTS) {
    if (!allFamilies.has(curated.family)) missing.push(curated.family);
  }
  if (missing.length > 0) {
    throw new Error(
      `Curated families missing from Google snapshot — did Google rename them?\n  ${missing.join('\n  ')}`,
    );
  }

  const fileBody = formatGoogleFontsFile(fonts);

  const targetPath = resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../src/google-fonts.ts',
  );
  mkdirSync(dirname(targetPath), { recursive: true });
  writeFileSync(targetPath, fileBody, 'utf8');

  process.stdout.write(
    `Wrote ${fonts.length} families to ${targetPath}\n`,
  );
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.stack : err}\n`);
  process.exit(1);
});
