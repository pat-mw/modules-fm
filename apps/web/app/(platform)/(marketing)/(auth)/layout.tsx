import type { ReactNode } from 'react';

/**
 * Centred auth-page layout. Wraps `/login`, `/signup`, `/welcome`,
 * `/reset-password`. Renders nothing fancy — pages compose their own
 * chrome (see `_components/auth-chrome.tsx` for the onboarding flow)
 * on top of this centered container.
 *
 * Container width is `max-w-md` so the wordmark + heading chrome used
 * on `/signup` and `/welcome` has room to breathe without feeling
 * stretched on the shorter `/login` / `/reset-password` forms.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background flex min-h-screen items-center-safe justify-center px-6 py-16">
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
