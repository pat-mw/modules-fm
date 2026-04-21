'use client';

/**
 * Root TanStack Query provider. One QueryClient per browser session, hence
 * the `useState` lazy init — creating it at module scope would share cache
 * between different windows during SSR-after-navigation.
 *
 * Matches `apps/ui-smoke/app/providers.tsx` one-to-one.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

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
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
