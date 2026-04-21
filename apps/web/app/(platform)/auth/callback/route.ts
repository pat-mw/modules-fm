import { NextResponse, type NextRequest } from 'next/server';

import { createServerSupabaseClient } from '@modules-fm/auth/server';

/**
 * Lands users coming back from a Supabase email confirmation link.
 *
 * The Supabase email template embeds `?code=<one-time-token>`; we
 * exchange it server-side via `auth.exchangeCodeForSession`. On success
 * the cookies are written by the Supabase server client (using the same
 * cookie adapter as `createServerSupabaseClient`), and we redirect to
 * the `?next=` path (defaults to `/dashboard`).
 *
 * `signUpWithPassword` in `@modules-fm/auth/server/actions` points
 * Supabase at `${NEXT_PUBLIC_APP_URL}/auth/callback` for confirmations,
 * which is what brings the user here.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const code = searchParams.get('code');
  const next = searchParams.get('next') ?? '/dashboard';

  if (!code) {
    return NextResponse.redirect(new URL('/login?error=missing_code', req.url));
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      new URL(
        `/login?error=${encodeURIComponent(error.message)}`,
        req.url,
      ),
    );
  }

  return NextResponse.redirect(new URL(next, req.url));
}
