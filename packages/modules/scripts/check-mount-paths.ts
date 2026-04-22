#!/usr/bin/env tsx
/**
 * `pnpm modules:check-mount-paths` — CI drift check.
 *
 * Regenerates the body of `packages/modules/src/mount-paths.ts` in memory
 * (via the pure `buildMountPathsFile` helper — the same one `sync.ts`
 * writes to disk) and compares it byte-for-byte against the committed
 * file. Exits non-zero on any mismatch so CI fails the PR.
 *
 * Does NOT touch the database — safe to run in any CI that can run tsx.
 * Does NOT write to disk — running this locally never produces a diff.
 *
 * Fix: run `pnpm modules:sync` (which needs a DB) locally, commit the
 * updated file, push. The drift-check script prints the exact command
 * in its error message so the PR-author doesn't have to dig.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, relative } from 'node:path';

import { buildMountPathsFile } from './mount-paths-codegen';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MOUNT_PATHS_FILE = resolve(__dirname, '../src/mount-paths.ts');

async function main() {
  const { body: expected } = buildMountPathsFile();
  const actual = await readFile(MOUNT_PATHS_FILE, 'utf8');

  if (actual === expected) {
    console.log('✓ mount-paths.ts is up-to-date');
    process.exit(0);
  }

  const relPath = relative(process.cwd(), MOUNT_PATHS_FILE);
  console.error('✗ mount-paths.ts is out of sync with the module registry.');
  console.error('');
  console.error(`  ${relPath} does not match what \`pnpm modules:sync\` would produce.`);
  console.error('');
  console.error('  Fix: run `pnpm modules:sync` locally, commit the regenerated file, and push.');
  console.error('');
  console.error('  (A unified diff is printed below for quick inspection.)');
  console.error('');
  printUnifiedDiff(actual, expected);
  process.exit(1);
}

/**
 * Minimal diff output — just the first handful of changed lines, enough to
 * eyeball the drift in CI logs without pulling in a diff lib. Anything more
 * detailed can be derived locally with `pnpm modules:sync && git diff`.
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
    console.error('  … (more differences truncated; regenerate locally to see full diff)');
  }
}

main().catch((err) => {
  console.error('✗ modules:check-mount-paths failed unexpectedly');
  console.error(err);
  process.exit(1);
});
