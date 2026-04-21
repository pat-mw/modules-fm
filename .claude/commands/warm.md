# Warm Up

You are working on **modules.fm**, a multi-tenant microsite platform for artists. The repository you're in was scaffolded from a documentation-only starter kit. Your job is to implement the system described in the docs, or to continue work a previous session started.

## Step 1 — Load context

Read these files, in order, before doing anything else:

1. `README.md` — overview and philosophy
2. `docs/architecture.md` — the full system spec (this is the source of truth)
3. `docs/monorepo.md` — turborepo layout, package boundaries, shadcn setup
4. `docs/getting-started.md` — local dev setup (Docker + Supabase CLI)
5. `docs/modules.md` — the three real modules we're building first
6. `scratchpads/README.md` — how cross-session progress tracking works

Then, look at `scratchpads/` and read the latest update file under every subdirectory. This is how you pick up context from previous sessions. If the subdirectory is relevant to the current feature, then don't just read the latest file, read all the files - to understand full progress of this feature from previous sessions.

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

1. Decide whether it continues an existing scratchpad or starts a new one. Name scratchpads by feature or session, not by date: `scratchpads/bootstrap/`, `scratchpads/hero-module/`, `scratchpads/custom-domains/`.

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

4. Keep commits small and named after the scratchpad update they correspond to, e.g. `bootstrap: update_03 — initial Drizzle schema`.

## Step 4 — Self-improvement and knowledge capture

When you learn something important that is likely to save time in future sessions, you must persist that learning before ending the session. Do one or more of the following:

1. Update relevant documentation in `docs/`.
2. Update your warm-up instructions in `.claude/commands/warm.md` when the behavior should become a standing rule for future sessions.
3. Add a new focused document when the information deserves separation from existing docs.

Use this rule of thumb: if future-you would probably re-discover the same thing, write it down now.

## Ownership and maintenance

The agent owns `docs/` and `scratchpads/`.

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
