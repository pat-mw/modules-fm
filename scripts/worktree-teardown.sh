#!/usr/bin/env bash
#
# worktree-teardown.sh — stop everything this worktree spun up.
#
# Identifies processes whose cwd is inside this worktree, tears down
# any Tailscale Serve mappings forwarding to ports those processes
# are listening on, then kills the processes (TERM → KILL).
#
# Used as the `worktree.teardown` hook in `paseo.json` and exposed
# as `pnpm teardown` for manual invocation. Safe to run multiple
# times — idempotent.
#
# Why per-worktree (not `tailscale serve reset` for everything):
# multiple worktrees can run dev servers + Tailscale Serve mappings
# in parallel (`pnpm dev:mobile` is designed for that). A teardown
# that wipes ALL Tailscale mappings would clobber the other
# worktrees' previews. Scoping by "PIDs whose cwd is inside this
# worktree" tears down only what this worktree owns.

set -uo pipefail

WORKTREE="$(cd "$(dirname "$0")/.." && pwd -P)"
echo "Tearing down worktree: $WORKTREE"

# ── 1. Find listening PIDs whose cwd is inside this worktree ──────
# `lsof -nP -iTCP -sTCP:LISTEN` lists every listening TCP socket; we
# pull out the PIDs and check each one's cwd. Iterating only over
# listening PIDs (not every process on the system) keeps this fast
# even with hundreds of background processes.
LISTENING_PIDS="$(
  lsof -nP -iTCP -sTCP:LISTEN -Fp 2>/dev/null \
    | awk '/^p/ {print substr($0, 2)}' \
    | sort -u
)"

OUR_PIDS=()
OUR_PORTS=()
for pid in $LISTENING_PIDS; do
  # `lsof -d cwd -a -p $pid -Fn` outputs three records:
  #   p<pid> / fcwd / n<path>
  # We want the `n<path>` line — match by leading `n`, strip it.
  cwd="$(lsof -d cwd -a -p "$pid" -Fn 2>/dev/null \
    | awk '/^n/ {print substr($0, 2); exit}')"
  if [[ -z "$cwd" ]]; then
    continue
  fi
  # Match prefix — the worktree path or any path that resolves there.
  case "$cwd" in
    "$WORKTREE"|"$WORKTREE"/*)
      OUR_PIDS+=("$pid")
      # `-Fn` for `-d cwd -a -p` emits this PID's full FD list, which
      # mixes socket addresses with file paths and breaks downstream
      # parsing. Read the human-readable form of the listen sockets
      # only and pull the `:<port>` off the NAME column.
      while IFS= read -r port; do
        [[ -n "$port" ]] && OUR_PORTS+=("$port")
      done < <(
        lsof -nP -iTCP -sTCP:LISTEN -p "$pid" 2>/dev/null \
          | awk 'NR>1 {n=$NF; if (n=="(LISTEN)") n=$(NF-1); sub(/.*:/, "", n); print n}' \
          | grep -E '^[0-9]+$' \
          | sort -u
      )
      ;;
  esac
done

if [[ "${#OUR_PIDS[@]}" -eq 0 ]]; then
  echo "  no listening processes in this worktree"
else
  echo "  found ${#OUR_PIDS[@]} listening PID(s): ${OUR_PIDS[*]}"
fi

# ── 2. Tear down matching Tailscale Serve mappings ────────────────
# For each local port we found, look up any `tailscale serve` mapping
# forwarding to that port and remove it. Other worktrees' mappings
# stay intact because their forward ports won't match anything in
# OUR_PORTS.
if command -v tailscale >/dev/null 2>&1 \
   && tailscale status >/dev/null 2>&1; then
  for port in "${OUR_PORTS[@]:-}"; do
    [[ -z "$port" ]] && continue
    tailnet_port="$(
      tailscale serve status --json 2>/dev/null \
        | LOCAL="$port" python3 -c '
import json, os, sys
local = os.environ["LOCAL"]
status = json.load(sys.stdin)
for hostport, web in (status.get("Web") or {}).items():
    p = hostport.rsplit(":", 1)[-1]
    for _, h in (web.get("Handlers") or {}).items():
        if h.get("Proxy", "").endswith(":" + local):
            print(p); sys.exit(0)
'
    )"
    if [[ -n "$tailnet_port" ]]; then
      if [[ "$tailnet_port" == "443" ]]; then
        tailscale serve --bg=false "$port" >/dev/null 2>&1 || true
      else
        tailscale serve --https="$tailnet_port" off >/dev/null 2>&1 || true
      fi
      echo "  stopped tunnel: :$tailnet_port → :$port"
    fi
  done
fi

# ── 3. Kill the processes ─────────────────────────────────────────
# Also catches pnpm / turbo parents by cmdline match — the listening
# `next-server` is a grandchild and killing only it sometimes leaves
# the parent restart-looping. Belt-and-braces: TERM by PID list, then
# kill any leftover by cmdline.
if [[ "${#OUR_PIDS[@]}" -gt 0 ]]; then
  for pid in "${OUR_PIDS[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
fi

# Parents / siblings whose command line includes the worktree path.
# Excludes this teardown script itself ($$ = current PID).
PARENT_PIDS="$(
  ps -axww -o pid=,command= \
    | awk -v w="$WORKTREE" -v self="$$" '
        $1 != self && index($0, w) > 0 \
          && $0 ~ /pnpm|turbo|next|node|tsx/ \
          { print $1 }
      '
)"
for pid in $PARENT_PIDS; do
  kill "$pid" 2>/dev/null || true
done

# Grace period, then SIGKILL any survivor.
sleep 2
for pid in ${OUR_PIDS[*]:-} $PARENT_PIDS; do
  if kill -0 "$pid" 2>/dev/null; then
    kill -9 "$pid" 2>/dev/null || true
  fi
done

echo "teardown complete"
