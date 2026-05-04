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

`scratchpads/` is the cross-session memory of every in-flight initiative on this repo. Each workstream gets its own subdirectory named by feature — `scratchpads/mvp-surfaces/`, `scratchpads/custom-domains/`, `scratchpads/stream/`, `scratchpads/dashboard-ui-finesse/`. Inside each subdirectory:

- `update_01.md` — the workstream kickoff: slice plan, ground rules carried forward from prior workstreams, entry state.
- `update_NN.md` — one per session, in order. The latest is the most recent state.
- `verification-outstanding.md` — optional; lists local-env checks owed on each open PR for that workstream.
- A few workstreams archive a `README.md` or similar with retro notes when they wrap.

How to pick the right one:

1. **If the user names a workstream in their prompt** (e.g. "continuing the stream workstream", "pick up dashboard-ui-finesse"), that's the directory. Read `<workstream>/update_01.md` first, then the highest-numbered `update_NN.md`. Only read earlier updates if you need context on a specific slice the latest references.
2. **If the user doesn't name one**, list `scratchpads/`, look at modification times, and ask which one to pick up. Don't guess — workstreams overlap and the wrong choice is a silent waste of context.
3. **Skim `verification-outstanding.md`** for the chosen workstream if it exists — it surfaces "this PR can't run smoke locally yet" caveats. If you're about to open a new PR, add a section for it before pushing. If the current sandbox can't run Supabase / `pnpm dev`, everything that needs a live stack goes there rather than being silently skipped.

**Archived workstreams.** Some subdirectories are wrap-ups, not in-flight. Tell the difference by reading the final update's `State:` field — `complete` with no follow-up update means archived. Examples that have wrapped up include `scratchpads/bootstrap/` (the original scaffolding phase — package scaffolds, `apps/web` skeleton, `hero` module, fumadocs migration, seed all landed there; final state is `bootstrap/update_19.md`). Don't read archived updates end-to-end; only open a specific one when you're debugging something that workstream touched and a commit message or kickoff `update_01.md` points you at it.

Any brand-new feature that's meaningfully separate from any in-flight workstream gets its own subdirectory. Don't fold scope-creep into a sibling workstream's slice plan — open a new directory with its own `update_01.md` kickoff.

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

1. Decide whether it continues an existing scratchpad or starts a new one. Name scratchpads by feature or session, not by date: `scratchpads/mvp-surfaces/`, `scratchpads/custom-domains/`, `scratchpads/theme-editor/`, `scratchpads/stream/`. Continue an existing workstream when the task is a slice on its plan; spin up a new top-level directory only when the task is meaningfully separate from any in-flight workstream's slice plan.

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

## Mobile / live dev preview

When the user wants to test the app on their phone (or any device on their tailnet — iPad, second laptop), default to **Tailscale Serve** via the helper script in this repo. Don't reach for ngrok, Cloudflare quick tunnels, or `localhost`-with-IP; those don't get the per-branch deterministic URLs, parallel-mapping support, or the tunnel-host tenant routing the Tailscale flow gives you.

End state — once `pnpm dev` is up:

```sh
pnpm dev:mobile          # forward :3000 to https://<host>:<port>
pnpm dev:mobile:list     # show all current Serve mappings
pnpm dev:mobile:off      # tear down the mapping for :3000
pnpm dev:mobile:reset    # `tailscale serve reset` (wipe all)
pnpm teardown            # stop everything this worktree spun up — dev + tunnels
```

Each git branch hashes deterministically to a unique HTTPS port, so re-running on the same branch reuses the same URL (stable QR), and parallel branches/agents on the same machine coexist without clashing.

When you give the user the URL, **always print BOTH the root and the demo-tenant variant** so they don't have to remember the cookie magic:

- **Root (platform shell — marketing, dashboard, login, signup):** `https://<host>:<port>/`
- **Demo tenant microsite:** `https://<host>:<port>/?_tenant=demo` — the middleware sets a sticky `_tunnel_tenant=demo` cookie on first hit; subsequent navigation inside the tenant stays put. Visit `?_tenant=` (empty) to clear the cookie and return to root.

Tunnel-host tenant routing is dev-only: `parseHost` recognises `.ts.net`, `.trycloudflare.com`, and `.ngrok*` suffixes and treats them as root by default unless a query param / cookie opts into a tenant. Production hosts are unaffected.

If `tailscale serve` errors with "your Tailscale account does not support getting TLS certs", the tailnet needs HTTPS Certificates enabled at https://login.tailscale.com/admin/dns — ask the user to flip it; don't proceed until certs work.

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
