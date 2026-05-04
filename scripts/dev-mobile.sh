#!/usr/bin/env bash
#
# dev-mobile.sh — expose the local dev server to your phone over
# Tailscale Serve, at a stable HTTPS URL on the tailnet (no Funnel,
# no public exposure).
#
# Usage:
#   ./scripts/dev-mobile.sh           # forward 3000 (default)
#   ./scripts/dev-mobile.sh 4000      # forward a different port
#   ./scripts/dev-mobile.sh --off     # tear down (port 3000)
#   ./scripts/dev-mobile.sh --off 4000
#
# Prereqs (one-time):
#   - tailscale CLI installed and the daemon running
#   - this device authenticated on the tailnet (`tailscale status`)
#   - HTTPS Certificates enabled on the tailnet:
#     https://login.tailscale.com/admin/dns
#   - qrencode installed (Homebrew: `brew install qrencode`)
#
# The MagicDNS hostname is derived dynamically from
# `tailscale status --json`, so the script works on any machine.

set -euo pipefail

OFF=0
PORT=""
for arg in "$@"; do
  case "$arg" in
    --off|-d|--down)
      OFF=1
      ;;
    --help|-h)
      sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      if [[ -z "$PORT" ]]; then
        PORT="$arg"
      else
        echo "error: unexpected argument: $arg" >&2
        exit 2
      fi
      ;;
  esac
done

PORT="${PORT:-3000}"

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

# Derive the MagicDNS name. `Self.DNSName` ends with a trailing dot —
# strip it. Falls back gracefully if jq isn't installed by using
# python3 (always present on macOS).
HOST="$(
  tailscale status --json \
    | python3 -c "import sys,json; n=json.load(sys.stdin)['Self']['DNSName']; print(n.rstrip('.'))"
)"

if [[ -z "$HOST" ]]; then
  echo "error: could not derive MagicDNS hostname from tailscale status" >&2
  exit 1
fi

URL="https://$HOST"

if [[ "$OFF" -eq 1 ]]; then
  # Tear down. `serve --bg=false` removes the background mapping for
  # the given port; falls through to `serve reset` if that errors,
  # which clears the entire Serve config (acceptable since this script
  # only ever sets one mapping).
  if tailscale serve --bg=false "$PORT" >/dev/null 2>&1; then
    echo "stopped: $URL → :$PORT"
  else
    tailscale serve reset
    echo "reset Serve config"
  fi
  exit 0
fi

# Configure Serve. `--bg` runs the proxy in the background so the
# script can exit and the mapping persists across `tailscaled`
# restarts.
tailscale serve --bg "$PORT" >/dev/null

echo
echo "$URL  →  http://127.0.0.1:$PORT"
echo

if command -v qrencode >/dev/null 2>&1; then
  qrencode -t ANSIUTF8 "$URL"
else
  echo "(install qrencode for a scannable QR — \`brew install qrencode\`)"
fi

echo
echo "tailscale serve status:"
tailscale serve status
