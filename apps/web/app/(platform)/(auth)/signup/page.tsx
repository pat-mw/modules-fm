import Link from 'next/link';

import { SignupForm } from '@modules-fm/auth/components/SignupForm';

import { AuthChrome } from '../_components/auth-chrome';

export const metadata = { title: 'Create account · modules.fm' };

export default function SignupPage() {
  return (
    <AuthChrome step="Sign up" stepNumber={1} heading="Create your account.">
      <div className="space-y-6">
        <SignupForm />
        <p className="text-muted-foreground text-sm">
          Already signed up?{' '}
          <Link className="text-foreground underline" href="/login">
            Sign in
          </Link>
          .
        </p>
      </div>
    </AuthChrome>
  );
}
