'use client';

import { useRouter } from 'next/navigation';
import * as React from 'react';

import { createBrowserSupabaseClient } from '@modules-fm/auth/client';

/**
 * Client-side callback for the Supabase password-reset email link.
 *
 * Supabase's `/auth/v1/verify` endpoint redirects here with the session
 * tokens in the URL HASH (implicit flow), not as `?code=` query params.
 * Hashes never hit the server, so this MUST be a client page — not a
 * route handler — to read them. The flow:
 *
 *   email → `GET /auth/v1/verify` (Supabase) → 303 to
 *     `/auth/reset-password/confirm#access_token=…&refresh_token=…`
 *   → this page reads the hash, calls `supabase.auth.setSession(...)`
 *     on the browser client (writes auth cookies), then
 *   → `router.replace('/reset-password/confirm')` to the form page.
 *
 * Why not switch to PKCE instead? PKCE requires a `code_verifier` that's
 * stored client-side during the initial `resetPasswordForEmail` call.
 * Our server-action flow has no client-side state at that point, so
 * Supabase falls back to implicit. Handling it here is simpler than
 * reshaping the initial request path.
 */
export default function ResetPasswordConfirmCallback() {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const hash = window.location.hash.replace(/^#/, '');
    const params = new URLSearchParams(hash);
    const access_token = params.get('access_token');
    const refresh_token = params.get('refresh_token');

    if (!access_token || !refresh_token) {
      setError('Invalid or expired reset link. Start again from /reset-password.');
      return;
    }

    const supabase = createBrowserSupabaseClient();
    void supabase.auth
      .setSession({ access_token, refresh_token })
      .then(({ error: setErr }) => {
        if (setErr) {
          setError(setErr.message);
          return;
        }
        router.replace('/reset-password/confirm');
      });
  }, [router]);

  return (
    <div className="bg-background flex min-h-screen items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm space-y-4">
        {error ? (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        ) : (
          <p className="text-muted-foreground text-sm" role="status">
            Finishing password reset…
          </p>
        )}
      </div>
    </div>
  );
}
