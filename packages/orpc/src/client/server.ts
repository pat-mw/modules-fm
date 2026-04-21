/**
 * Server-side caller — for RSCs and server actions.
 *
 * Unlike the `react.ts` helper, this one *doesn't* go over HTTP. It
 * invokes procedures directly with a pre-built context, so the call
 * stays in-process. That's important for:
 *
 *   - RSCs that need data on the server before returning HTML
 *   - Server actions that want to reuse the same procedure they'd
 *     otherwise call over RPC
 *
 * Usage:
 *
 * ```ts
 * import { headers } from 'next/headers';
 * import { createServerCaller } from '@modules-fm/orpc/client/server';
 *
 * export default async function Page() {
 *   const caller = await createServerCaller(await headers());
 *   const me = await caller.auth.me();
 *   // ...
 * }
 * ```
 *
 * Note: the resulting caller is a plain nested-function object — call
 * procedures as `caller.foo.bar(input)`, not `caller.foo.bar.query(...)`.
 */

import { createRouterClient } from '@orpc/server';

import { buildContext } from '../context.js';
import { coreRouter, type CoreRouter } from '../router-core.js';

/**
 * Build a direct in-process caller bound to the current request's
 * headers. Callers are per-request — don't cache one across requests,
 * or you'll leak the context.
 */
export async function createServerCaller(headers: Headers) {
  const context = await buildContext({ headers });
  return createRouterClient(coreRouter, { context });
}

export type ServerCaller = Awaited<ReturnType<typeof createServerCaller>>;
export type { CoreRouter };
