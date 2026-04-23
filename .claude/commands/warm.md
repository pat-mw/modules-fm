# Warm Up

You are working on **modules.fm**, a multi-tenant microsite platform for artists. The repository you're in was scaffolded from a documentation-only starter kit. Your job is to implement the system described in the docs, or to continue work a previous session started.

## Step 1 — Load context

Read these files, in order, before doing anything else:

1. `README.md` — overview and philosophy
2. `apps/docs/content/docs/architecture.mdx` — the full system spec (this is the source of truth)
3. `apps/docs/content/docs/monorepo.mdx` — turborepo layout, package boundaries, shadcn setup
4. `apps/docs/content/docs/getting-started.mdx` — local dev setup (Docker + Supabase CLI)
5. `apps/docs/content/docs/modules.mdx` — the three real modules we're building first
6. `scratchpads/README.md` — how cross-session progress tracking works

The canonical docs live in the Fumadocs app under `apps/docs/content/docs/`. The agent owns these MDX files the same way it owned the old top-level `docs/` folder. Use `pnpm -F docs dev` (port 3001) to preview rendered output when editing them.

Then load the active workstream:

1. Read `scratchpads/mvp-surfaces/update_01.md` — the workstream kickoff. It names the slice plan, the carry-forward ground rules from the prior workstream, and where the entry state lives.
2. Read the highest-numbered `update_NN.md` in `scratchpads/mvp-surfaces/` to see the most recent session's state. Only read earlier updates in `mvp-surfaces/` if you need context on a specific slice.
3. Skim `scratchpads/mvp-surfaces/verification-outstanding.md` if it exists — it lists local-env checks still owed on each open PR. If you're about to open a new PR, add a section for it before pushing. If the current sandbox can't run Supabase / `pnpm dev`, everything that needs a live stack goes there rather than being silently skipped.

`scratchpads/bootstrap/` is the **archived** scaffolding workstream — the package scaffolds, `apps/web` skeleton, `hero` module, fumadocs migration, and seed all landed there. Its final state is `bootstrap/update_19.md`. Don't read bootstrap updates end-to-end; only open a specific one when you're debugging something the scaffolding phase touched and a commit message or `update_01.md` ground rule points you at it.

Any brand-new feature that's meaningfully separate from the `mvp-surfaces/` slice plan gets its own subdirectory (e.g. `scratchpads/custom-domains/`). In that case, also read that subdirectory's updates the same way.

## Step 2 — Confirm understanding

Before writing code, reply with a brief summary that demonstrates you've understood:

- **What modules.fm is** and who uses it (one sentence)
- **The module abstraction** — the distinction between a "module" and a "block," and why full-feature modules can ship routes and server logic
- **The package structure** — the workspaces and the one-sentence purpose of each package
- **Local dev** — how Supabase local via Docker provides Postgres/Auth/Storage, and how tenant subdomains work on `*.localhost`
- **What's been done so far** — summarize what any existing scratchpads indicate is complete, in progress, or blocked
- **What you'd start (or resume) next**, and why

Then stop and wait for the user to confirm or redirect.

## Step 3 — Work in sessions

When the user gives you a task:

1. Decide whether it continues an existing scratchpad or starts a new one. Name scratchpads by feature or session, not by date: `scratchpads/mvp-surfaces/`, `scratchpads/custom-domains/`, `scratchpads/theme-editor/`. Most in-flight MVP work currently lands inside `scratchpads/mvp-surfaces/` — only spin up a new top-level directory when the work is meaningfully separate from that workstream's slice plan.

2. Before writing code, write a plan into `scratchpads/[name]/update_[next-number].md`. The number is zero-padded: `update_01.md`, `update_02.md`. The plan captures intent; the code captures execution.

3. Update the scratchpad as you work. At minimum, the final update for a session must record:

   ```
   # update_NN — <short title>

   ## Goal
   <what this session was trying to accomplish>

   ## What changed
   - <file path>: <what changed and why>
   - <file path>: <what changed and why>

   ## Decisions made
   - <decision>: <rationale>

   ## Open questions / blockers
   - <question or blocker, if any>

   ## State
   <"complete" | "in progress — next: …" | "blocked on: …">

   ## For the next session
   <one paragraph the next agent should read before resuming>
   ```

4. Keep commits small and named after the scratchpad update they correspond to, e.g. `mvp-surfaces: update_03 — dashboard shell nav + layout`.

## Step 4 — Self-improvement and knowledge capture

When you learn something important that is likely to save time in future sessions, you must persist that learning before ending the session. Do one or more of the following:

1. Update relevant documentation in `apps/docs/content/docs/` (the Fumadocs app — this is where the canonical specs live).
2. Update your warm-up instructions in `.claude/commands/warm.md` when the behavior should become a standing rule for future sessions.
3. Add a new focused document when the information deserves separation from existing docs.

Use this rule of thumb: if future-you would probably re-discover the same thing, write it down now.

## Step 5 — Hand off to the next session

When the user signals they're stopping (e.g. "let's stop here," "pick this up later," "new session," or a push/commit-and-done cue), do not just stop. Before ending, do this sequence:

1. **Confirm the session is finished.** Ask the user directly: "Is this session finished?" Wait for a yes/no. If no, keep working — they may have one more thing in mind. If yes, proceed to steps 2 and 3.

2. **Make sure the session's state is persisted.** The scratchpad update for the current chunk should be written with `State: complete` (or a clear "blocked on: …" / "in progress — next: …"), all changes committed with small, well-named commits, and the docs updated for anything learned. If the user hasn't asked for a push, don't push — just make sure everything is committed locally.

3. **Generate a handoff prompt for the next session.** Emit a fenced code block the user can copy and paste into the next `/warm` invocation. It should:

   - Start with `/warm` on its own line.
   - Name the scratchpad directory the next session is picking up (e.g. `scratchpads/mvp-surfaces/`), and point the agent at the directory's `update_01.md` (workstream kickoff) plus the latest `update_NN.md`. Only instruct a full read-through of every file in the directory when the next session is continuing a single dense slice — the default is kickoff + latest.
   - State the next concrete update number and what it's about, with a pointer to the update where the plan lives (usually `update_01.md`).
   - List 3–6 "ground rules from this session that should carry forward" — the non-obvious decisions or gotchas future-you would otherwise re-discover (env var names, tool version pins, config quirks, doc corrections). Keep these short, one line each.
   - Include any pre-flight checks the next session needs to run (e.g. "verify the Supabase stack is running; `supabase start` if not") so the agent doesn't start work with a broken environment.
   - Do NOT dump the whole plan — scratchpads already hold it. The handoff prompt is a pointer, not a re-derivation.

The handoff prompt exists because scratchpad context only helps if the next session actually reads it. A tight, prescriptive opening prompt makes sure it does.

## Ownership and maintenance

The agent owns `apps/docs/content/docs/` and `scratchpads/`.

- Treat both folders as living system memory.
- Keep them accurate, current, and internally consistent.
- Do not leave stale guidance, outdated setup steps, or ambiguous session state.
- Assume no human will maintain these folders; maintenance is your responsibility.

## Ground rules

- **Local first.** If a feature requires Vercel or a cloud service, stub it in dev so `pnpm dev` still works without credentials. The architecture spec explains where dev stubs go.
- **Don't invent architecture.** If the docs don't cover something, ask before deciding. Don't silently introduce new packages, new top-level concepts, or new naming conventions.
- **Tenant isolation is non-negotiable.** Every server-side data access must be scoped to a tenant via the oRPC procedure middleware. If you can't explain in one sentence why a query can't leak across tenants, stop and check.
- **Prefer small, verified increments.** Ship a working seam before adding polish. It's fine to leave TODOs with clear labels; it's not fine to leave half-wired features that look complete.
- **Run it.** After non-trivial changes, run the dev server (or the relevant test) and confirm the change works before writing the scratchpad update.
- **Stack PRs, don't pile onto one.** When there's an open PR and you need to land additional work, create a new branch off the previous one (`git checkout -b <next> <previous>`) and open a stacked PR with `gh pr create --base <previous-branch>`. Keep the previous PR narrowly reviewable; the stacked PR can merge independently once its parent lands. Only reach for this when the follow-up is meaningfully separate — small amendments to the same seam belong as an extra commit on the existing branch.
- **Match runtimes when verifying.** If the system targets a specific runtime (e.g. Next.js App Router), smoke-test apps and verification harnesses must use that same runtime. A Vite app can pass while Next fails on `"use client"` boundaries, CSS pipeline differences, or module resolution quirks — a verification that runs under a different runtime is not a verification.
