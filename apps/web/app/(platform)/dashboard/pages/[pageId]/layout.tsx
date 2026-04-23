import type { ReactNode } from 'react';

/**
 * Builder layout — full-viewport, no sidebar chrome. Lives OUTSIDE
 * the `(shell)` route group so the dashboard sidebar doesn't wrap it.
 * Auth gating is inherited from `dashboard/layout.tsx` one level up.
 *
 * The shell is intentionally skinny: the real builder sets up its own
 * three-pane flex layout inside the server loader.
 */
export default function PageBuilderLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="bg-background flex h-screen flex-col overflow-hidden">
      {children}
    </div>
  );
}
