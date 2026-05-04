import Link from 'next/link';

import { requireSession } from '@modules-fm/auth/server';
import { SetNewPasswordForm } from '@modules-fm/auth/components/SetNewPasswordForm';

export const metadata = { title: 'Set new password · modules.fm' };

/**
 * Final step of the password-reset flow. Reached from the email link:
 *
 *   email → `GET /auth/reset-password/confirm?code=…` (route handler
 *            exchanges the code for a session, redirects here)
 *        → this page (centred auth shell, `SetNewPasswordForm`)
 *        → `updatePassword` server action
 *        → `/dashboard?passwordReset=1`
 *
 * Gated on a session. If the user arrives directly (no prior code
 * exchange) they're bounced to `/reset-password` so they can start the
 * flow from the top. `requireSession`'s default redirect is `/login`;
 * overriding it keeps the UX coherent for this specific page.
 */
export default async function ResetPasswordConfirmPage() {
  await requireSession('/reset-password?error=session_expired');

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Set a new password</h1>
        <p className="text-muted-foreground text-sm">
          Choose a new password for your account. You&apos;ll be signed in
          once it&apos;s saved.
        </p>
      </div>
      <SetNewPasswordForm />
      <p className="text-muted-foreground text-sm">
        Changed your mind?{' '}
        <Link className="text-foreground underline" href="/dashboard">
          Back to dashboard
        </Link>
        .
      </p>
    </div>
  );
}
