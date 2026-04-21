import Link from 'next/link';

import { ResetPasswordForm } from '@modules-fm/auth/components/ResetPasswordForm';

export const metadata = { title: 'Reset password · modules.fm' };

export default function ResetPasswordPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Reset password</h1>
        <p className="text-muted-foreground text-sm">
          Enter your account email and we&apos;ll send you a reset link.
        </p>
      </div>
      <ResetPasswordForm />
      <p className="text-muted-foreground text-sm">
        Remembered it?{' '}
        <Link className="text-foreground underline" href="/login">
          Sign in
        </Link>
        .
      </p>
    </div>
  );
}
