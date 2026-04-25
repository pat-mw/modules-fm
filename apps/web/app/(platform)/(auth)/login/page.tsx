import Link from 'next/link';
import { Suspense } from 'react';

import { redirectIfAuthed } from '@modules-fm/auth/server';
import { LoginForm } from '@modules-fm/auth/components/LoginForm';

export const metadata = { title: 'Sign in · modules.fm' };

export default async function LoginPage() {
  await redirectIfAuthed();
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="text-muted-foreground text-sm">
          Welcome back. Enter your credentials to continue.
        </p>
      </div>
      {/*
        LoginForm reads `?redirectTo=` via `useSearchParams`, which forces
        Next 15 to bail out of static rendering for any subtree that uses
        it. Wrapping in Suspense lets the page shell prerender and the
        form hydrate at request time.
      */}
      <Suspense fallback={<div className="h-48" aria-hidden="true" />}>
        <LoginForm />
      </Suspense>
      <div className="text-muted-foreground space-y-1 text-sm">
        <p>
          No account?{' '}
          <Link className="text-foreground underline" href="/signup">
            Create one
          </Link>
          .
        </p>
        <p>
          Forgot your password?{' '}
          <Link className="text-foreground underline" href="/reset-password">
            Reset it
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
