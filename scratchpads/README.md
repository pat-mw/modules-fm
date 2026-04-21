# Scratchpads

This folder is where **every Claude Code session writes progress updates**. It's the bridge between sessions: when you come back to a feature days or weeks later, the scratchpad tells you (and any new agent) exactly where things stand.

## Structure

```
scratchpads/
├── README.md                 ← this file
├── bootstrap/                ← a feature or session name in kebab-case
│   ├── update_01.md
│   ├── update_02.md
│   └── update_03.md
├── hero-module/
│   └── update_01.md
└── custom-domains/
    ├── update_01.md
    └── update_02.md
```

One directory per feature or major work-item. Updates within a directory are zero-padded and sequential.

## Update format

Every update follows the same shape:

```markdown
# update_NN — <short title>

## Goal
What this session (or slice of the session) was trying to accomplish.

## What changed
- `path/to/file`: what changed, and why
- `path/to/another`: what changed, and why

## Decisions made
- Decision: short rationale
- Decision: short rationale

## Open questions / blockers
- Question or blocker, if any. Empty is fine.

## State
One of:
- `complete`
- `in progress — next: <specific thing>`
- `blocked on: <specific thing>`

## For the next session
One paragraph the next agent should read before resuming. Point at the
specific files that matter and name the decision that's already made so
the next session doesn't relitigate it.
```

## Rules of the road

- **Write the plan before the code.** The first update for a feature captures what you intend to do. Later updates capture what actually happened.
- **Reference files by path.** `packages/db/src/schema/core.ts`, not "the schema file." Future-you will thank present-you.
- **Be honest about blockers.** "Blocked on: need a decision from the user about X" is a valid state. Don't fake progress.
- **Close loops.** When a blocker is resolved in a later update, say so. When a feature is truly done, the final update says `State: complete` and that's the last entry for that directory.
- **Small updates beat one giant one.** Update whenever a meaningful chunk lands. If a session spans hours, write multiple updates.

## How new sessions pick up

A new session running `/warm` reads every update under every subdirectory. That's how context persists. If you start new work, create a new subdirectory; if you're continuing, append `update_NN.md` to the existing one.
