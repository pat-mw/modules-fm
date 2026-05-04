#!/usr/bin/env bash
#
# dev-mobile.sh — expose the local dev server to your phone over
# Tailscale Serve at a stable HTTPS URL on the tailnet (no Funnel,
# no public exposure).
#
# Multiple agents/branches can run in parallel. Each branch hashes
# deterministically to a unique HTTPS port so re-running the same
# branch reuses the same URL, and parallel branches coexist as
# separate `https://<host>:<port>` mappings under the same
# MagicDNS hostname.
#
# Usage:
#   ./scripts/dev-mobile.sh                       # forward :3000 (default)
#   ./scripts/dev-mobile.sh 4000                  # forward a different local port
#   ./scripts/dev-mobile.sh --tenant demo         # target a specific tenant
#                                                 # (appends ?_tenant=demo to URL/QR)
#   ./scripts/dev-mobile.sh --off                 # tear down whatever maps to :3000
#   ./scripts/dev-mobile.sh --off 4000            # tear down mapping for :4000
#   ./scripts/dev-mobile.sh --off --all           # `tailscale serve reset` (wipe all)
#   ./scripts/dev-mobile.sh --list                # show current Serve mappings
#
# Prereqs (one-time):
#   - tailscale CLI installed + daemon running + this device authed
#   - HTTPS Certificates enabled on the tailnet
#     (admin: https://login.tailscale.com/admin/dns)
#   - qrencode installed (`brew install qrencode`) — optional but
#     recommended for the scannable terminal QR
#
# The MagicDNS hostname is derived dynamically from
# `tailscale status --json` so the script works on any device on
# any tailnet without hardcoding.

set -euo pipefail

OFF=0; ALL=0; LIST=0
LOCAL_PORT=""
TENANT=""
while (( $# )); do
  arg="$1"
  case "$arg" in
    --off|-d|--down) OFF=1 ;;
    --all) ALL=1 ;;
    --list|-l|ls|list) LIST=1 ;;
    --tenant|-t)
      shift
      TENANT="${1:-}"
      if [[ -z "$TENANT" ]]; then
        echo "error: --tenant requires a slug" >&2
        exit 2
      fi
      ;;
    --tenant=*)
      TENANT="${arg#--tenant=}"
      ;;
    --help|-h)
      sed -n '2,32p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    -*)
      echo "error: unknown flag: $arg" >&2
      exit 2
      ;;
    *)
      if [[ -z "$LOCAL_PORT" ]]; then
        LOCAL_PORT="$arg"
      else
        echo "error: unexpected argument: $arg" >&2
        exit 2
      fi
      ;;
  esac
  shift
done
LOCAL_PORT="${LOCAL_PORT:-3000}"

# ── Pre-flight ────────────────────────────────────────────────────
if ! command -v tailscale >/dev/null 2>&1; then
  echo "error: tailscale CLI not found on PATH" >&2
  echo "  install with: brew install tailscale" >&2
  exit 1
fi

if ! tailscale status >/dev/null 2>&1; then
  echo "error: tailscale daemon not running or not logged in" >&2
  echo "  start with: sudo brew services start tailscale" >&2
  echo "  log in with: tailscale up" >&2
  exit 1
fi

# ── List mode (does not need MagicDNS derivation, exits early) ────
if [[ "$LIST" -eq 1 ]]; then
  tailscale serve status
  exit 0
fi

# ── Derive MagicDNS hostname ──────────────────────────────────────
# Self.DNSName ends with a trailing dot — strip it. Always derived;
# never hardcoded, so renaming the device in the Tailscale admin
# console works on the next run with no script changes.
HOST="$(
  tailscale status --json \
    | python3 -c "import sys,json; n=json.load(sys.stdin)['Self']['DNSName']; print(n.rstrip('.'))"
)"
if [[ -z "$HOST" ]]; then
  echo "error: could not derive MagicDNS hostname" >&2
  exit 1
fi

# ── Off / reset modes ─────────────────────────────────────────────
if [[ "$OFF" -eq 1 ]]; then
  if [[ "$ALL" -eq 1 ]]; then
    tailscale serve reset
    echo "all serve mappings cleared"
    exit 0
  fi

  # Find the HTTPS port whose handler proxies to 127.0.0.1:LOCAL_PORT
  # and tear it down. Unambiguous regardless of branch — we don't
  # need to recompute the slug-to-port hash to clean up.
  PORT="$(
    tailscale serve status --json \
      | LOCAL="$LOCAL_PORT" python3 -c '
import json, os, sys
local = os.environ["LOCAL"]
status = json.load(sys.stdin)
for hostport, web in (status.get("Web") or {}).items():
    port = hostport.rsplit(":", 1)[-1]
    for _, h in (web.get("Handlers") or {}).items():
        if h.get("Proxy", "").endswith(":" + local):
            print(port); sys.exit(0)
'
  )"
  if [[ -z "$PORT" ]]; then
    echo "no mapping found forwarding to :$LOCAL_PORT"
    exit 0
  fi
  if [[ "$PORT" == "443" ]]; then
    tailscale serve --bg=false "$LOCAL_PORT" >/dev/null
  else
    tailscale serve --https="$PORT" off >/dev/null
  fi
  echo "stopped: https://$HOST:$PORT  →  :$LOCAL_PORT"
  exit 0
fi

# ── Branch slug ───────────────────────────────────────────────────
BRANCH="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || true)"
if [[ -z "$BRANCH" || "$BRANCH" == "HEAD" ]]; then
  # Detached HEAD or no git — fall back to short SHA
  BRANCH="$(git rev-parse --short=8 HEAD 2>/dev/null || echo no-git)"
fi
SLUG="$(
  printf '%s' "$BRANCH" \
    | tr '[:upper:]' '[:lower:]' \
    | sed -E 's/[^a-z0-9-]+/-/g; s/-+/-/g; s/^-+//; s/-+$//'
)"
[[ -z "$SLUG" ]] && SLUG="branch"

# ── Pick Serve port ───────────────────────────────────────────────
# Deterministic from slug so the same branch always lands on the
# same port (idempotent, QR survives re-runs). Range [8443, 8543).
# `shasum` for portability across macOS / Linux.
HASH_OFFSET="$(
  printf '%s' "$SLUG" | shasum -a 256 \
    | head -c 8 \
    | python3 -c "import sys; print(int(sys.stdin.read(), 16) % 100)"
)"
CANDIDATE=$((8443 + HASH_OFFSET))

# Walk Serve config: if CANDIDATE is already mapped to OUR local
# port, reuse it (idempotent). If mapped to a DIFFERENT local port,
# scan upward for the next free Serve port.
read_status() { tailscale serve status --json 2>/dev/null || echo '{}'; }

port_state() {
  # Echoes "free" / "same" / "other"
  local probe="$1" local="$2"
  read_status | PORT="$probe" LOCAL="$local" python3 -c '
import json, os, sys
port = os.environ["PORT"]
local = os.environ["LOCAL"]
status = json.load(sys.stdin)
web = status.get("Web") or {}
for hostport, w in web.items():
    if hostport.rsplit(":", 1)[-1] != port:
        continue
    for _, h in (w.get("Handlers") or {}).items():
        proxy = h.get("Proxy", "")
        if proxy.endswith(":" + local):
            print("same"); sys.exit(0)
    print("other"); sys.exit(0)
print("free")
'
}

PORT="$CANDIDATE"
LIMIT=$((CANDIDATE + 100))
while :; do
  STATE="$(port_state "$PORT" "$LOCAL_PORT")"
  case "$STATE" in
    free|same) break ;;
    other)
      PORT=$((PORT + 1))
      if [[ "$PORT" -ge "$LIMIT" ]]; then
        echo "error: no free Serve port in [$CANDIDATE, $LIMIT)" >&2
        exit 1
      fi
      ;;
  esac
done

# ── Configure Serve ───────────────────────────────────────────────
if [[ "$STATE" != "same" ]]; then
  tailscale serve --https="$PORT" --bg "$LOCAL_PORT" >/dev/null
fi

URL="https://$HOST:$PORT"
# `--tenant` appends `?_tenant=<slug>` so the middleware overrides the
# default `NEXT_PUBLIC_DEV_TUNNEL_TENANT_SLUG` for this one preview.
# Encoded into both the printed URL and the QR — the phone scan lands
# directly on the chosen tenant.
if [[ -n "$TENANT" ]]; then
  URL="$URL/?_tenant=$TENANT"
fi

echo
printf "branch:  %s\n" "$SLUG"
printf "local:   :%s\n" "$LOCAL_PORT"
[[ -n "$TENANT" ]] && printf "tenant:  %s\n" "$TENANT"
printf "url:     %s\n" "$URL"
echo

if command -v qrencode >/dev/null 2>&1; then
  qrencode -t ANSIUTF8 "$URL"
else
  echo "(install qrencode for a scannable QR — \`brew install qrencode\`)"
fi

echo
echo "all serve mappings:"
tailscale serve status
