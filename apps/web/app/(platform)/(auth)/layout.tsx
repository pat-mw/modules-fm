import type { ReactNode } from 'react';

/**
 * Centred auth-page layout. Wraps `/login`, `/signup`, `/reset-password`.
 * Renders nothing fancy — these pages exist so a user can authenticate
 * before reaching the dashboard.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background flex min-h-screen items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}
