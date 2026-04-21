'use client';

/**
 * Shared React-side oRPC client for the smoke app.
 *
 * Single module-level instance so every client component that imports
 * `api` / `utils` hits the same RPCLink + the same generated query
 * keys. The actual QueryClient lives in `providers.tsx`.
 *
 * `url` is computed from `window.location.origin` so the underlying
 * `RPCLink` (which does `new URL(url)`) gets an absolute URL. Bare
 * paths like `/api/orpc` work for fetch but fail WHATWG URL parsing.
 */

import { createORPCReactClient } from '@modules-fm/orpc/client/react';
import type { CoreRouter } from '@modules-fm/orpc';

const apiUrl =
  typeof window === 'undefined'
    ? 'http://localhost:5199/api/orpc'
    : `${window.location.origin}/api/orpc`;

export const { client: api, utils } = createORPCReactClient<CoreRouter>({
  url: apiUrl,
});
