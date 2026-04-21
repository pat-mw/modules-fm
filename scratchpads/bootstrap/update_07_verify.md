# update_07_verify — smoke-test `apps/ui-smoke` + runtime verification

## Goal

update_07 scaffolded `packages/ui` and passed typecheck, but we had no
way to exercise the CSS pipeline, `use client` directives, or the
component runtime end-to-end without an actual app. This update lands
`apps/ui-smoke` — a minimal Next.js 15 App Router app that renders every
primitive — and uses it to verify the package works in the same runtime
the real `apps/web` will eventually use.

## What changed

- `apps/ui-smoke/package.json` — Next 15.1, React 19, `@tailwindcss/postcss`,
  `@modules-fm/ui` (workspace), plus `react-hook-form` + `zod` +
  `@hookform/resolvers` to exercise the form primitive. Dev command pins
  port 5199 so `.claude/launch.json` can target it.
- `apps/ui-smoke/{next.config.ts,postcss.config.mjs,next-env.d.ts,tsconfig.json}`
  — standard Next + Tailwind v4 wiring. `transpilePackages: ["@modules-fm/ui"]`
  so Next transpiles our source TS/TSX directly without a prebuild step.
- `apps/ui-smoke/app/layout.tsx` — RSC root layout.
- `apps/ui-smoke/app/globals.css` — imports `@modules-fm/ui/styles/globals.css`
  and adds `@source "../../../packages/ui/src"` so Tailwind v4 scans the
  shared component source for class usage.
- `apps/ui-smoke/app/page.tsx` — `"use client"` gallery that renders every
  primitive: button in all 8 variants/sizes, card, dialog (with label +
  input inside), a zod-validated form with textarea + error messages,
  result display after submit. Has `data-testid` attributes for drive-by
  automation.
- `.claude/launch.json` — `ui-smoke` entry pinned to port 5199 so
  `preview_start` can drive it in future sessions.

## Verification results (Next dev server @ localhost:5199)

| Check | Result |
|-------|--------|
| `pnpm install` at root | clean |
| `pnpm --filter @modules-fm/ui-smoke typecheck` | pass |
| `pnpm --filter @modules-fm/ui-smoke build` (Next production) | pass — Route (app) `/` 44.5 kB, 146 kB first load JS |
| Dev server boot | Ready in 1.1 s |
| Initial render | page renders; heading, card, 8 button variants, form all visible |
| `body` computed `background-color` | `lab(100 0 0)` — oklch(1 0 0) resolved ✓ |
| `body` computed `color` | `lab(2.75… 0 0)` — oklch(0.145 0 0) resolved ✓ |
| `body` computed `font-family` | `Inter, ui-sans-serif, …` — `--font-sans` from brand preset ✓ |
| Radix dialog open | portal renders, overlay dims, close button + focus ring visible |
| Form submit with invalid values | `aria-invalid=true` on both inputs; messages "Not an email" / "Too short" |
| Form submit with valid values | `data-testid="form-result"` shows `Got: ada@example.com / Hello world` |

Everything wires up: Tailwind v4 scanning reaches across the workspace
boundary, CSS variables in globals.css resolve into `@theme inline`
tokens, `use client` directives carry through, Radix portals work, react-
hook-form + zodResolver validates and submits.

## Decisions made

- **Stacked PR instead of adding to update_07's PR.** PR #1 is scoped to
  "land packages/ui". This adds a consumer app to exercise it — same
  seam, but large enough to be a reviewable unit on its own. Branch
  `bootstrap/update-07-verify-ui` is based on `bootstrap/update-07-ui`;
  PR base targets that branch.
- **Next.js, not Vite.** Initial scaffold used Vite because it was the
  quickest way to stand up a React page. User (rightly) pushed back that
  Vite and Next have different module resolution, CSS pipelines, and
  RSC semantics — a smoke test that passes under Vite doesn't actually
  prove the UI works in the real runtime. Switched to Next 15 App Router
  with `@tailwindcss/postcss`, which mirrors what `apps/web` will use
  in update_11. Cost: ~1 more dev dep (`@tailwindcss/postcss` instead
  of `@tailwindcss/vite`).
- **`apps/ui-smoke` as a separate app, not building on `apps/web`.**
  update_11 owns `apps/web`'s full scaffold (middleware, route groups,
  oRPC, auth) and shouldn't be preempted. A thin smoke app keeps the
  seams separate. It also stays useful as a design-system gallery after
  `apps/web` exists — regression net for UI-package changes.
- **`@source "../../../packages/ui/src"` in globals.css.** Tailwind v4's
  automatic content discovery doesn't cross workspace boundaries in a
  way we can rely on; the explicit `@source` directive is the supported
  mechanism for pointing at sibling packages' source.
- **`transpilePackages: ["@modules-fm/ui"]`.** Next refuses to pull TS/TSX
  directly from a workspace package by default. `transpilePackages`
  tells it to include them in the compile. Alternative would be building
  `@modules-fm/ui` to JS, which adds a build step — not worth it for a
  source-only package.
- **`.claude/launch.json` checked in.** Makes the preview integration
  reproducible across sessions. Small, stable, worth committing.

## Open questions / blockers

- `apps/ui-smoke` is not wired into turbo pipelines explicitly — it
  picks up the root `build` / `typecheck` tasks via turbo's default
  behaviour but has no per-task tuning. If build time becomes annoying
  we can add `"apps/ui-smoke"` to `turbo.json` filters. Not a blocker.
- If `apps/web` (update_11) adopts different Tailwind config (e.g.
  custom safelist) we may drift. Worth revisiting when update_11 lands.

## State

complete — smoke app builds, boots, and every verified surface works
as expected. PR #2 stacked on PR #1.

**Post-CI rebase (Apr 2026):** After PR #3 landed GitHub Actions on `main`,
PR #1 was rebased onto the new `main` and this branch was rebased onto the
rebased PR #1. `pnpm typecheck` (4 tasks) and `pnpm build` (1 task —
`@modules-fm/ui-smoke` Next production build) both pass locally post-rebase.

## For the next session

`apps/ui-smoke` is a live gallery of every primitive in `packages/ui`.
Run `pnpm --filter @modules-fm/ui-smoke dev` to boot (or use the
`ui-smoke` launch config). When adding new components to
`packages/ui`, drop a render into `apps/ui-smoke/app/page.tsx` before
calling the change done — the app exists specifically to catch
"compiles fine, explodes at runtime" regressions.

Next in the bootstrap plan: update_08 — `packages/auth` (Supabase client
factories with `/server` + `/client` subpaths, session helpers,
login/signup/reset forms consuming `packages/ui`).
