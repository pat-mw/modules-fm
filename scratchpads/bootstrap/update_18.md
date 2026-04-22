# update_18 — add `apps/docs/` (fumadocs), aligned to monorepo versions

## Goal

Land a minimal docs-site shell at `apps/docs/` using fumadocs, but with
versions pinned to match the rest of the monorepo (Next 15, React 19.0,
TS 5.6, Zod 3, `@types/node` 22). The scaffold from
`npx create-fumadocs-app` produced a bleeding-edge combo (Next 16,
React 19.2, TS 6, Zod 4, fumadocs 16, eslint 10 pre-release) that would
fork the workspace's dependency graph.

## Plan

1. Patch `apps/docs/package.json`:
   - deps: fumadocs-core/ui → 15.8.5, fumadocs-mdx stays 14.3.1,
     next → ^15.1.0, react/react-dom → ^19.0.0, zod → ^3.23.8.
   - devDeps: @types/node → ^22, @types/react{,-dom} → ^19.0.0,
     eslint-config-next → ^15.1.0, typescript → ^5.6.0,
     tailwindcss/@tailwindcss/postcss → ^4.0.0, postcss → ^8.4.0,
     eslint → ^9.0.0. @types/mdx unchanged.
2. Verify `apps/docs/source.config.ts` doesn't use Zod 4 syntax.
3. `pnpm install` at repo root.
4. `pnpm -F docs build` — fumadocs-mdx postinstall + next build.
5. `pnpm -F docs dev` — smoke on :3001.
6. `pnpm typecheck` — whole-workspace typecheck still green.
7. If step 3/5 reveals fumadocs 15→16 API drift, reconcile using
   fumadocs 15.x docs.
8. Commit + push branch.

## Rationale (preserved for future sessions)

- fumadocs 15.8.5 is latest in the 15.x line; peers
  `next: 14.x || 15.x`, `react: 18.x || 19.x`, `tailwind: ^3.4.14 || ^4`.
- fumadocs-mdx 14.3.1 peer-requires `next ^15.3 || ^16` and
  `react ^19.2`. Our `^15.1` / `^19.0` are lower bounds; pnpm resolves
  to latest patch, which satisfies.
- Targeting TS 5.6 / Zod 3 / @types/node 22 matches every other
  workspace package. Avoids pnpm hoisting two `@types/node` majors.
- eslint 10 is pre-release as of 2026-04 — pin to 9.

## Actual result (pivot)

The pin-to-v15 plan was **not** completed in update_18's session. The
scaffold produced v16 / react-19.2 / zod-4 / TS-6 node_modules and
lockfile, and only `apps/docs/package.json` was partially patched to
claim v15 ranges. Nothing re-ran `pnpm install` to reconcile, so the
lockfile and the package manifest diverged — local builds worked
because node_modules was already populated at v16, but CI with
`pnpm install --frozen-lockfile` on PR #15 caught the mismatch:

    ERR_PNPM_OUTDATED_LOCKFILE — 15 dependencies are mismatched
      fumadocs-core (lockfile: 16.8.1, manifest: 15.8.5)
      next           (lockfile: 16.2.4, manifest: ^15.1.0)
      zod            (lockfile: ^4.3.6, manifest: ^3.23.8)
      …etc

Decision at the PR-fix step: **accept the v16 scaffold rather than
downgrade.** The generated source uses v16 API shapes — e.g.
`apps/docs/src/lib/source.ts` does
`import { docs } from 'collections/server'`, a fumadocs-16 pattern —
so downgrading to v15 would mean rewriting the scaffold to the v15
API for marginal dep-graph-hygiene benefit. Instead, patch
`apps/docs/package.json` to match the lockfile at v16 exactly, and
let pnpm hoist two majors of `@types/node` / TS where workspaces
disagree (the workspace typecheck is green at this config, so the
hoisting is harmless in practice).

Updated `apps/docs/package.json` specifiers (to match the
existing lockfile):

- `fumadocs-core` `16.8.1`, `fumadocs-ui` `16.8.1`,
  `fumadocs-mdx` `14.3.1` (unchanged)
- `next` `16.2.4`, `eslint-config-next` `16.2.4` (both exact)
- `react` / `react-dom` `^19.2.5`, `@types/react` `^19.2.14`,
  `@types/react-dom` `^19.2.3`
- `zod` `^4.3.6`
- `@tailwindcss/postcss` `^4.2.2`, `tailwindcss` `^4.2.2`,
  `postcss` `^8.5.10`
- `@types/node` `^25.6.0`, `typescript` `^6.0.3`,
  `eslint` `^10.2.1`

After the patch, `pnpm install --frozen-lockfile` is a no-op and the
workspace `pnpm typecheck` + `pnpm -F docs build` both pass.

### Follow-up CI fix — `@hookform/resolvers` zod-version resolution

A first CI run after the v16 pin surfaced a subtler issue: once zod
4 entered the workspace (required by fumadocs-core@16 peer dep), the
shared `.pnpm/node_modules/zod` hoist slot resolved to zod 4, and
TypeScript in `packages/auth` started seeing zod 4's `ZodType<any,
any, $ZodTypeInternals<any, any>>` signature from
`@hookform/resolvers/zod.d.ts`, which conflicted with the
`ZodEffects<...>` values from auth's own zod 3 imports:

    error TS2345: Argument of type 'ZodEffects<…>' is not assignable
      to parameter of type 'ZodType<any, any, $ZodTypeInternals<any, any>>'.

Root cause: `@hookform/resolvers@3.10.0` declares only
`react-hook-form` as a peer, so pnpm doesn't create separate store
entries per zod major — it just relies on the hoisted zod, which
depends on which version got installed last. Fix: declare zod as a
peer of `@hookform/resolvers` via `pnpm.packageExtensions` in the
root `package.json`:

    "pnpm": {
      "packageExtensions": {
        "@hookform/resolvers@3.10.0": {
          "peerDependencies": {
            "zod": "^3.23.8 || ^4.0.0"
          }
        }
      }
    }

With this, pnpm creates a resolver store entry per consuming zod
version — `@hookform+resolvers@3.10.0_..._zod@3.25.76/` for auth
and (if ever needed) `_zod@4.../` for a future docs consumer. Each
consumer's TS resolution points at its own zod major. Verified on a
cold install: `rm -rf node_modules && pnpm install --frozen-lockfile
&& pnpm typecheck` now passes 11/11.

## State

complete (at the v16 versions shipped by the scaffold; see the
pivot note above for why the v15 pin plan was abandoned).
