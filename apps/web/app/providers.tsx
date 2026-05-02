'use client';

/**
 * Root TanStack Query provider. One QueryClient per browser session, hence
 * the `useState` lazy init — creating it at module scope would share cache
 * between different windows during SSR-after-navigation.
 *
 * Also mounts `next-themes` so `<html>` gains/loses the `.dark` class as
 * the operator picks Light / Dark / System from the dashboard sidebar.
 * `attribute="class"` matches the `@custom-variant dark (&:is(.dark *))`
 * rule in `packages/ui/src/styles/globals.css`.
 *
 * Matches `apps/ui-smoke/app/providers.tsx` plus the theme provider —
 * tenant render paths (`/s/[host]/…`) emit their own scoped CSS so they
 * don't depend on `<html>.dark`.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { ThemeProvider } from '@modules-fm/ui/components/theme-provider';

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5_000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ThemeProvider>
  );
}
