/**
 * Mounts the oRPC fetch handler at `/api/orpc/*`. All methods route to the
 * same handler — oRPC's RPC protocol is method-aware internally.
 *
 * Bound to `appRouter` (= `coreRouter` + module routers). Composition
 * lives in the dedicated `@modules-fm/router` package, which sits above
 * both `@modules-fm/orpc` and `@modules-fm/modules` and exposes the
 * single composed router shape used across every consuming app.
 */

import { createRequestHandler } from '@modules-fm/orpc/server';
import { appRouter } from '@modules-fm/router';

const handle = createRequestHandler(appRouter);

export const GET = handle;
export const POST = handle;
export const HEAD = handle;
