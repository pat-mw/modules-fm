"use client";

/**
 * Mobile-friendly diagnostic trace. Fire-and-forget POST to
 * `/api/debug-trace` so the dev server log captures the event —
 * useful when reproducing a bug on a phone that can't easily expose
 * its devtools console.
 *
 * Also mirrors to `console.info` so desktop reproductions still work
 * via the usual route. No throw if the network call fails.
 */

const POST_URL = "/api/debug-trace";
let sessionId: string | null = null;

function getSessionId(): string {
  if (sessionId) return sessionId;
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    sessionId = crypto.randomUUID().slice(0, 8);
  } else {
    sessionId = Math.random().toString(36).slice(2, 10);
  }
  return sessionId;
}

export function dbgTrace(event: string, payload?: unknown): void {
  const session = getSessionId();
  const at = new Date().toISOString();
  const data = { session, at, event, payload };
  // eslint-disable-next-line no-console
  console.info(`[dbg] ${event}`, payload ?? "");
  if (typeof window === "undefined") return;
  try {
    void fetch(POST_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(data),
      // Survives page transitions per the Beacon-style spec; ignored
      // by some older browsers (no problem — just becomes a normal
      // fetch which is also fine).
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Swallow — diagnostics must not break the flow they're tracing.
  }
}
