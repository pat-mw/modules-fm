# update_19 — migrate root `docs/` into `apps/docs/content/docs/`

## Goal

update_18 scaffolded the fumadocs app but left it showing the
`create-fumadocs-app` defaults (title "My App", `fuma-nama/fumadocs`
GitHub pointer, placeholder `index.mdx` + `test.mdx`). This update
makes the fumadocs app the canonical documentation surface: migrate
the four authoritative specs from repo-root `docs/` into
`apps/docs/content/docs/` as frontmatter-tagged MDX, delete the root
`docs/` folder, and repoint every live reference at the new location.

## Plan

1. **Scratchpad first** (this file).
2. **Fumadocs app settings.**
   - `apps/docs/src/lib/shared.ts`:
     - `appName` → `"modules.fm docs"`
     - `gitConfig` → `{ user: 'pat-mw', repo: 'modules-fm', branch: 'main' }`
   - `apps/docs/src/app/docs/[[...slug]]/page.tsx`: githubUrl path
     needs to be `apps/docs/content/docs/${page.path}` — the scaffold's
     default `content/docs/${page.path}` points to a non-existent path
     in our monorepo layout.
3. **Content migration (MDX, with frontmatter).**
   - Remove `apps/docs/content/docs/test.mdx` (scaffold placeholder).
   - Rewrite `apps/docs/content/docs/index.mdx` as the docs home,
     adapted from repo-root `README.md` plus a recommended-reading
     order linking into the four pages.
   - `architecture.mdx` ← `docs/architecture.md` verbatim, with
     `title: Architecture` / `description: ...` frontmatter.
   - `monorepo.mdx` ← `docs/monorepo.md` verbatim, frontmatter added.
   - `getting-started.mdx` ← `docs/getting-started.md` verbatim.
   - `modules.mdx` ← `docs/modules.md` verbatim.
   - All four source docs already avoid bare `<Tag>` / `{expr}` in
     prose (angle-bracket tokens like `<slug>` are always inside
     backticks or code fences), so MDX accepts them as-is.
4. **Sidebar ordering** via `apps/docs/content/docs/meta.json`:
   `["index", "getting-started", "architecture", "monorepo", "modules"]`.
5. **Home page.** `apps/docs/src/app/(home)/page.tsx` updated to
   reflect the repo name and link into `/docs` as the primary entry.
6. **Delete** `docs/` at repo root (chosen over symlinks — fumadocs
   is now the single source of truth).
7. **Repoint references.**
   - `README.md` — reading-order list points at `apps/docs/content/docs/*.mdx`.
   - `.claude/commands/warm.md` — Step 1 reading order references
     updated; downstream references to `docs/` replaced with the
     fumadocs paths.
   - Docstring references in `packages/tenant/src/reserved.ts`,
     `packages/module-kit/src/index.ts`, `packages/env/src/server.ts`
     bumped to the new paths.
8. **Verify.** `pnpm -F docs build` (catches any MDX parse or
   frontmatter errors), then `pnpm -F docs dev` on :3001 and visit
   each page.
9. **Commit** as `bootstrap: update_19 — migrate docs to apps/docs/content/`.

## Decisions

- **Fumadocs as canonical source of truth.** Confirmed by the user;
  symlinks rejected because fumadocs-specific syntax (e.g. `<Cards>`
  in the index) would otherwise leak into the root markdown mirror.
- **Continue in `scratchpads/bootstrap/`.** update_18 is still
  in progress for the docs-app scaffold; this migration is the
  natural completion of that work. New subdirectory would split an
  inherently sequential story.
- **File slugs match old filenames.** `getting-started.mdx`, etc.
  — keeps external links working after a repo search-and-replace,
  and makes every "see `docs/architecture.md`" comment trivially
  translatable to "see `apps/docs/content/docs/architecture.mdx`".
- **Descriptions in frontmatter are short.** Fumadocs renders them
  under the title and uses them for search snippets; one line each.

## What changed

- `apps/docs/content/docs/index.mdx` — rewrote as the docs home
  (adapted from root `README.md`); uses `<Cards>` to link into the
  four migrated pages.
- `apps/docs/content/docs/{getting-started,architecture,monorepo,modules}.mdx`
  — migrated verbatim from `docs/*.md`, with the H1 replaced by
  fumadocs frontmatter (`title`, `description`).
- `apps/docs/content/docs/meta.json` — controls sidebar ordering:
  `index → getting-started → architecture → monorepo → modules`.
- `apps/docs/content/docs/test.mdx` — deleted (scaffold placeholder).
- `apps/docs/src/lib/shared.ts` — `appName` → `"modules.fm docs"`,
  `gitConfig` → `pat-mw/modules-fm@main`.
- `apps/docs/src/app/docs/[[...slug]]/page.tsx` — githubUrl template
  now points at `apps/docs/content/docs/${page.path}` (was
  `content/docs/${page.path}` from the scaffold, which doesn't exist
  in this monorepo layout).
- `apps/docs/src/app/(home)/page.tsx` — replaced the scaffold "Hello
  World" with a modules.fm-branded landing that links into `/docs`.
- Cross-references inside the migrated MDX (5 call-sites) rewritten
  from `` `docs/<name>.md` `` to proper fumadocs internal links
  (`[Title](/docs/<slug>)`), so they now resolve and highlight on
  hover.
- `docs/` — deleted at repo root (fumadocs is now the single source
  of truth).
- `README.md` — reading-order list and "see also" pointers repointed
  at `apps/docs/content/docs/*.mdx`; added a pointer to
  `pnpm -F docs dev` for rendered output.
- `.claude/commands/warm.md` — Step 1 reading list, Step 4
  self-improvement target, and the ownership paragraph all updated.
- `packages/tenant/src/reserved.ts`, `packages/module-kit/src/index.ts`,
  `packages/env/src/server.ts` — docstring references to
  `docs/<name>.md` updated to `apps/docs/content/docs/<name>.mdx`.

## Verification

- `pnpm typecheck` — 11/11 pass.
- `pnpm -F docs build` — compiled successfully; 5 static docs pages
  generated (`/docs`, `/docs/architecture`, `/docs/getting-started`,
  `/docs/monorepo`, `/docs/modules`) plus the LLM/OG variants.
- Preview (`pnpm -F docs dev` on :3001) — user confirmed home +
  sidebar + each page renders cleanly, no MDX parse errors.

## Decisions

- **Fumadocs as canonical source of truth.** Confirmed by the user;
  symlinks rejected because fumadocs-specific syntax (e.g. `<Cards>`
  in the index) would otherwise leak into the root markdown mirror.
- **Continue in `scratchpads/bootstrap/`.** update_18 was the
  fumadocs-app scaffold; this migration is the natural completion.
  A separate directory would split an inherently sequential story.
- **File slugs match old filenames.** `getting-started.mdx`, etc.
  — keeps external references trivially translatable ("see
  `docs/architecture.md`" → "see `apps/docs/content/docs/architecture.mdx`").
- **Descriptions kept to one line.** Fumadocs renders them under the
  title and uses them for search snippets.
- **Cross-reference `docs/*.md` strings in code comments bumped,
  not removed.** They were inline-code (backticks), so rendered fine
  either way; rewriting them to the new paths preserves the
  grep-ability of "where does this spec live?" for future sessions.

## Open questions

None.

## State

complete.

## For the next session

The canonical docs are now at `apps/docs/content/docs/*.mdx`. Treat
that folder the same way the agent treated the old top-level `docs/`
— it is owned by the agent and is where any architectural / setup /
module-spec change lands. Run `pnpm -F docs dev` (port 3001) to
preview rendered output when editing them. When adding a new page,
remember to list its slug in `meta.json` to control sidebar ordering.
The `githubUrl` in `apps/docs/src/app/docs/[[...slug]]/page.tsx`
expects the repo path to be `apps/docs/content/docs/...`; if the
content directory ever moves, update that template too.
