#!/usr/bin/env tsx
/**
 * `pnpm tenant:check-fonts-drift` — CI drift check.
 *
 * Re-formats the committed `ALL_GOOGLE_FONTS` data through the
 * same `formatGoogleFontsFile` helper that `pnpm fonts:refresh`
 * uses, and compares byte-for-byte against the committed file.
 * Exits non-zero on any mismatch so CI fails the PR.
 *
 * Also verifies every `CURATED_GOOGLE_FONTS` family exists in
 * the snapshot — catches the case where the curated list adds a
 * family that hasn't been in a refresh yet, or where Google
 * renames a family and only one side of the pair was updated.
 *
 * OFFLINE — does not re-fetch from Google. Re-fetching in CI
 * would fail every time Google adds a new font, creating churn.
 * The snapshot is updated manually via `pnpm fonts:refresh`.
 *
 * Fix any failure: run `pnpm --filter @modules-fm/tenant fonts:refresh`
 * locally, commit the updated `packages/tenant/src/google-fonts.ts`,
 * push.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, relative } from 'node:path';

import { CURATED_GOOGLE_FONTS } from '../src/fonts';
import { ALL_GOOGLE_FONTS } from '../src/google-fonts';
import { formatGoogleFontsFile } from './google-fonts-codegen';

const __dirname = dirname(fileURLToPath(import.meta.url));
const GOOGLE_FONTS_FILE = resolve(__dirname, '../src/google-fonts.ts');

async function main() {
  // 1. Curated families must exist in the snapshot.
  const allFamilies = new Set(ALL_GOOGLE_FONTS.map((f) => f.family));
  const missingCurated = CURATED_GOOGLE_FONTS.filter(
    (f) => !allFamilies.has(f.family),
  );
  if (missingCurated.length > 0) {
    console.error(
      '✗ Curated families missing from `ALL_GOOGLE_FONTS` snapshot:',
    );
    for (const font of missingCurated) console.error(`  - ${font.family}`);
    console.error('');
    console.error(
      '  Did Google rename them? Run `pnpm fonts:refresh` and update',
    );
    console.error(
      '  `packages/tenant/src/fonts.ts` to match the current Google name.',
    );
    process.exit(1);
  }

  // 2. The committed file must match what the formatter produces.
  const expected = formatGoogleFontsFile(ALL_GOOGLE_FONTS);
  const actual = await readFile(GOOGLE_FONTS_FILE, 'utf8');

  if (actual === expected) {
    console.log(
      `✓ google-fonts.ts is up-to-date (${ALL_GOOGLE_FONTS.length} families)`,
    );
    process.exit(0);
  }

  const relPath = relative(process.cwd(), GOOGLE_FONTS_FILE);
  console.error('✗ google-fonts.ts is out of sync with the formatter.');
  console.error('');
  console.error(
    `  ${relPath} does not match what \`pnpm fonts:refresh\` would produce.`,
  );
  console.error('');
  console.error(
    '  Fix: run `pnpm --filter @modules-fm/tenant fonts:refresh` locally,',
  );
  console.error('  commit the regenerated file, and push.');
  console.error('');
  console.error('  (A unified diff is printed below for quick inspection.)');
  console.error('');
  printUnifiedDiff(actual, expected);
  process.exit(1);
}

/**
 * Minimal diff output — just the first handful of changed lines,
 * enough to eyeball the drift in CI logs without pulling in a diff
 * lib. Anything more detailed can be derived locally with
 * `pnpm fonts:refresh && git diff`.
 */
function printUnifiedDiff(a: string, b: string) {
  const aLines = a.split('\n');
  const bLines = b.split('\n');
  const max = Math.max(aLines.length, bLines.length);
  let changed = 0;
  for (let i = 0; i < max && changed < 10; i++) {
    const av = aLines[i];
    const bv = bLines[i];
    if (av !== bv) {
      if (av !== undefined) console.error(`  - ${av}`);
      if (bv !== undefined) console.error(`  + ${bv}`);
      changed++;
    }
  }
  if (changed === 10) {
    console.error(
      '  … (more differences truncated; regenerate locally to see full diff)',
    );
  }
}

main().catch((err) => {
  console.error('✗ tenant:check-fonts-drift failed unexpectedly');
  console.error(err);
  process.exit(1);
});
