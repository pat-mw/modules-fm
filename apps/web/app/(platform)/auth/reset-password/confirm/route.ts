import { NextResponse, type NextRequest } from 'next/server';

import { createServerSupabaseClient } from '@modules-fm/auth/server';

/**
 * Lands users coming back from a Supabase password-reset email.
 *
 * Like `/auth/callback`, the email link includes `?code=<one-time-token>`
 * which we exchange for a session here. After exchange the user has a
 * temporary signed-in state that lets them set a new password — the
 * actual "set new password" UI is a follow-up (see scratchpad open
 * questions). For now we redirect to `/dashboard?passwordReset=1` so
 * the gate logic is exercised end-to-end and the user lands somewhere
 * that won't 404.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const code = searchParams.get('code');

  if (!code) {
    return NextResponse.redirect(
      new URL('/login?error=missing_reset_code', req.url),
    );
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      new URL(
        `/reset-password?error=${encodeURIComponent(error.message)}`,
        req.url,
      ),
    );
  }

  return NextResponse.redirect(new URL('/dashboard?passwordReset=1', req.url));
}
