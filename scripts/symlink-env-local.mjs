#!/usr/bin/env node
/**
 * Self-heal `apps/web/.env.local` to point at the repo-root
 * `.env.local`.
 *
 * Local dev:        repo-root `.env.local` exists (paseo setup
 *                   symlinks it from the canonical worktree),
 *                   so we (re)create the link and Next.js loads
 *                   it on dev/build/start.
 *
 * CI / clean tree:  no repo-root `.env.local` exists, so we
 *                   leave `apps/web/.env.local` absent. The old
 *                   shell version (`test -e .env.local || ln -sf
 *                   ../../.env.local .env.local`) created a
 *                   broken symlink in this case, which crashed
 *                   `next build` with ENOENT on stat.
 *
 * Run via apps/web prebuild / predev / prestart. Idempotent;
 * recreates the symlink only if it's missing or broken.
 */

import { existsSync, lstatSync, readlinkSync, unlinkSync, symlinkSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const SOURCE = resolve(REPO_ROOT, '.env.local');
const TARGET = resolve(REPO_ROOT, 'apps/web/.env.local');
const RELATIVE_SOURCE = '../../.env.local';

function targetIsHealthy() {
  try {
    // statSync (not lstatSync) follows symlinks — broken links throw.
    statSync(TARGET);
    return true;
  } catch {
    return false;
  }
}

function targetIsBrokenSymlink() {
  try {
    const lst = lstatSync(TARGET);
    return lst.isSymbolicLink() && !targetIsHealthy();
  } catch {
    return false;
  }
}

if (!existsSync(SOURCE)) {
  // No source — typical CI environment. Don't leave a broken
  // symlink behind from a previous run on the same workspace.
  if (targetIsBrokenSymlink()) {
    unlinkSync(TARGET);
  }
  process.exit(0);
}

if (targetIsHealthy()) {
  // Symlink (or file) already resolves. Leave it.
  process.exit(0);
}

// Source exists, target either missing or broken — replace.
if (targetIsBrokenSymlink()) {
  unlinkSync(TARGET);
}
try {
  symlinkSync(RELATIVE_SOURCE, TARGET);
} catch (err) {
  if ((err && err.code) !== 'EEXIST') {
    console.error(`[symlink-env-local] failed: ${err && err.message ? err.message : err}`);
    process.exit(1);
  }
}
