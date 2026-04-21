/**
 * Fetch-adapter handler for the Next API route.
 *
 * `apps/web/app/api/orpc/[[...orpc]]/route.ts` is a thin re-export:
 *
 * ```ts
 * import { handleRequest } from '@modules-fm/orpc/server';
 * export const GET = handleRequest;
 * export const POST = handleRequest;
 * ```
 *
 * The `RPCHandler` class comes from `@orpc/server/fetch` — Next.js route
 * handlers run on the Web Fetch `Request` / `Response` primitives, so
 * that's the adapter we use (not the Node `IncomingMessage` one).
 */

import { RPCHandler } from '@orpc/server/fetch';

import { buildContext } from '../context.js';
import { coreRouter } from '../router-core.js';

const handler = new RPCHandler(coreRouter);

/**
 * Handle one oRPC request. Returns a `Response`, or a 404 if the path
 * didn't match a known procedure.
 */
export async function handleRequest(request: Request): Promise<Response> {
  const { matched, response } = await handler.handle(request, {
    prefix: '/api/orpc',
    context: await buildContext({ headers: request.headers }),
  });
  if (!matched) {
    return new Response('Not found', { status: 404 });
  }
  return response;
}

export { coreRouter };
export type { CoreRouter } from '../router-core.js';
