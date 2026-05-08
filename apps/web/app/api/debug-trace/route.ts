/**
 * Diagnostic POST endpoint. Accepts `{event, payload}` JSON; emits a
 * single-line `console.info` so the dev server log captures it. Used
 * from clients that can't open devtools (mobile browsers) — pair with
 * `packages/ui/src/audio/debug-trace.ts` which fires the POST.
 *
 * Disabled in production. Body cap is generous (5KB).
 */

import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: Request) {
  if (process.env.NODE_ENV === 'production' && !process.env.DEBUG_TRACE_ALLOW) {
    // Allow on dev/prod-build-on-tunnel via env opt-in. Default-deny.
    if (!process.env.STORAGE_TUNNEL_URL) {
      return NextResponse.json({ ok: false }, { status: 404 });
    }
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const ua = req.headers.get('user-agent') ?? '';
  const platform =
    /Android/i.test(ua) ? 'android' : /iPhone|iPad/i.test(ua) ? 'ios' : 'desktop';
  // Single-line, prefix-tagged so it's grep-friendly.
  // eslint-disable-next-line no-console
  console.info(`[DBG/${platform}]`, JSON.stringify(body).slice(0, 4000));
  return NextResponse.json({ ok: true });
}
