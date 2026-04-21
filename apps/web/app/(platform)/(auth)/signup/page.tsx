import Link from 'next/link';

import { SignupForm } from '@modules-fm/auth/components/SignupForm';

export const metadata = { title: 'Create account · modules.fm' };

export default function SignupPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Create account</h1>
        <p className="text-muted-foreground text-sm">
          Get a microsite at <span className="font-mono">{`{you}.modules.fm`}</span>{' '}
          in a few clicks.
        </p>
      </div>
      <SignupForm />
      <p className="text-muted-foreground text-sm">
        Already signed up?{' '}
        <Link className="text-foreground underline" href="/login">
          Sign in
        </Link>
        .
      </p>
    </div>
  );
}
