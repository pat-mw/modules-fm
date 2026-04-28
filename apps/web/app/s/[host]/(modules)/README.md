# `(modules)` — generated route shims

Contents of this directory are **generated** by `pnpm modules:codegen`
(or the wider `pnpm modules:sync`) from each module's
`manifest.capabilities.routes` declaration. The directory exists to
satisfy Next.js's filesystem-based App Router; the actual route
components live in `packages/modules/src/<slug>/routes/`.

**Do not edit any file in here by hand** — edits are overwritten on
the next codegen run. Hand-written content here triggers an explicit
"refusing to delete" error on the next sync; migrate it into the
matching module's `routes/` folder and declare it on the manifest.

## Why gitignored

Every file under this directory is a deterministic re-export derived
from a module's manifest. Committing them adds noise to PRs without
adding information — the manifest change is already the source of
truth. `.gitignore` and this `README.md` are the only tracked files;
either one is enough to keep the directory present in git so the
codegen always has a known landing pad (e.g. on a fresh whitelabel
fork that strips out every full-feature module).

## Regenerating

```bash
pnpm modules:codegen   # codegen only — what CI / Vercel build runs
pnpm modules:sync      # full sync: codegen + DB migrations + catalog upsert
```

The codegen runs as a Turbo dependency of `dev`, `build`, and
`typecheck`, so a fresh `pnpm install` followed by `pnpm dev` is
enough to materialise the tree on a new clone.

## Adding routes to a module

Edit the module's manifest:

```ts
// packages/modules/src/<slug>/manifest.ts
export const manifest = {
  ...
  capabilities: {
    routes: {
      mountPath: '/<your-mount>',
      pages: [
        { pattern: '', page: 'YourIndex' },
        { pattern: '[slug]', page: 'YourDetail' },
      ],
    },
  },
};
```

Re-export the named components from
`packages/modules/src/<slug>/routes/index.ts`, run
`pnpm modules:codegen`, and the shim tree appears here.

See [Tenant routing](../../../../../docs/content/docs/tenant-routing.mdx)
for the full schema, deferred capabilities, and the whitelabel fork
story.
