'use client';

/**
 * React-side oRPC client for the smoke app.
 *
 * Thin consumer of `@modules-fm/orpc/client/react`: that package owns
 * the client wiring (RPCLink, createORPCClient, TanStack-Query utils)
 * so every app uses the same pattern without reinventing it.
 */

import {
  type Api,
  type ApiUtils,
  createApi,
  createApiUtils,
  createRPCLink,
} from '@modules-fm/orpc/client/react';

const apiUrl =
  typeof window === 'undefined'
    ? 'http://localhost:5199/api/orpc'
    : `${window.location.origin}/api/orpc`;

const link = createRPCLink({ url: apiUrl });

export const api: Api = createApi(link);
export const utils: ApiUtils = createApiUtils(api);
