#!/usr/bin/env tsx
/**
 * `pnpm modules:check-module-routes` — CI drift + validity check.
 *
 * Two responsibilities:
 *   1. Validate manifest invariants the type system can't catch:
 *      mountPath uniqueness across modules, pattern uniqueness
 *      within a module, layouts that have at least one page
 *      under them.
 *   2. Compare the desired generated tree (from the pure
 *      `buildModuleRouteFiles()`) against what's actually on disk.
 *      Flags additions, deletions, or content drift.
 *
 * Does NOT touch the database — safe to run in any CI that can run
 * tsx. Does NOT write to disk — running locally never produces a
 * diff. Fix on drift: run `pnpm modules:codegen` (or
 * `pnpm modules:sync` for a full sweep) locally and re-commit.
 *
 * Export existence (e.g. that `ShowsIndex` actually exists in
 * `@modules-fm/modules/shows/routes`) is enforced by TypeScript
 * when typechecking the generated re-export — we don't duplicate
 * that check here.
 */

import { readFile, stat } from 'node:fs/promises';
import { relative } from 'node:path';

import { MODULE_REGISTRY } from '../src/registry';
import {
  buildModuleRouteFiles,
  GENERATED_HEADER,
  MODULES_TREE_ROOT,
  TRACKED_BASENAMES,
} from './module-routes-codegen';

async function main() {
  const errors: string[] = [];

  validateManifests(errors);
  await validateOnDisk(errors);

  if (errors.length > 0) {
    console.error('✗ module routes check failed:');
    for (const err of errors) console.error(`  - ${err}`);
    console.error('');
    console.error(
      '  Fix: run `pnpm modules:codegen` locally, commit changes (or untracked-status updates), and push.',
    );
    process.exit(1);
  }

  console.log('✓ module routes check passed');
  process.exit(0);
}

/* ─── manifest invariants ─────────────────────────────────────────── */

function validateManifests(errors: string[]) {
  const seenMountPaths = new Map<string, string>();

  for (const [slug, mod] of Object.entries(MODULE_REGISTRY)) {
    const routes = mod.manifest.capabilities.routes;
    if (!routes) continue;

    const existing = seenMountPaths.get(routes.mountPath);
    if (existing) {
      errors.push(
        `mountPath '${routes.mountPath}' is claimed by both '${existing}' and '${slug}'`,
      );
    }
    seenMountPaths.set(routes.mountPath, slug);

    if (!routes.pages || routes.pages.length === 0) continue;

    const layoutPatterns = new Set<string>();
    for (const layout of routes.layouts ?? []) {
      const norm = normalize(layout.pattern);
      if (layoutPatterns.has(norm)) {
        errors.push(
          `${slug}: duplicate layout pattern '${layout.pattern}'`,
        );
      }
      layoutPatterns.add(norm);
    }

    const pagePatterns = new Set<string>();
    for (const page of routes.pages) {
      const norm = normalize(page.pattern);
      if (pagePatterns.has(norm)) {
        errors.push(`${slug}: duplicate page pattern '${page.pattern}'`);
      }
      pagePatterns.add(norm);
    }

    // Every declared layout (other than the implicit module-root
    // pattern '') needs at least one page sitting under it; an
    // orphan layout would be silently invisible at runtime.
    for (const layout of routes.layouts ?? []) {
      const lp = normalize(layout.pattern);
      if (lp === '') continue;
      const hasChild = routes.pages.some((p) => {
        const pp = normalize(p.pattern);
        return pp === lp || pp.startsWith(lp + '/');
      });
      if (!hasChild) {
        errors.push(
          `${slug}: layout '${layout.pattern}' has no pages underneath it`,
        );
      }
    }
  }
}

/* ─── on-disk drift ───────────────────────────────────────────────── */

async function validateOnDisk(errors: string[]) {
  const { files } = buildModuleRouteFiles();
  const desired = new Map(files.map((f) => [f.path, f.content]));

  for (const [path, expected] of desired) {
    const actual = await readFile(path, 'utf8').catch(() => null);
    if (actual === null) {
      errors.push(
        `missing generated file: ${relative(process.cwd(), path)}`,
      );
      continue;
    }
    if (actual !== expected) {
      errors.push(
        `generated file out of date: ${relative(process.cwd(), path)}`,
      );
    }
  }

  if (await dirExists(MODULES_TREE_ROOT)) {
    for (const entry of await walk(MODULES_TREE_ROOT)) {
      if (TRACKED_BASENAMES.has(basename(entry))) continue;
      if (desired.has(entry)) continue;

      const content = await readFile(entry, 'utf8').catch(() => '');
      if (!content.startsWith(GENERATED_HEADER)) {
        errors.push(
          `non-generated file under (modules)/: ${relative(process.cwd(), entry)} ` +
            `(move into a module's routes/ folder and declare in the manifest)`,
        );
      } else {
        errors.push(
          `orphan generated file: ${relative(process.cwd(), entry)} ` +
            `(no matching manifest entry — re-run codegen to remove)`,
        );
      }
    }
  }
}

/* ─── helpers ─────────────────────────────────────────────────────── */

function normalize(pattern: string): string {
  return pattern.replace(/^\/+|\/+$/g, '').replace(/\/+/g, '/');
}

function basename(p: string): string {
  const ix = p.lastIndexOf('/');
  return ix === -1 ? p : p.slice(ix + 1);
}

async function dirExists(p: string): Promise<boolean> {
  try {
    const s = await stat(p);
    return s.isDirectory();
  } catch {
    return false;
  }
}

async function walk(dir: string): Promise<string[]> {
  const { readdir } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const out: string[] = [];
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, ent.name);
    if (ent.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}

main().catch((err) => {
  console.error('✗ modules:check-module-routes failed unexpectedly');
  console.error(err);
  process.exit(1);
});
