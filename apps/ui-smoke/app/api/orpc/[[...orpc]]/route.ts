/**
 * Mounts the oRPC fetch handler at `/api/orpc/*`. All methods route to
 * the same handler — oRPC's RPC protocol is method-aware internally.
 *
 * This file is the only thing an app has to write to expose the core
 * router; everything else is done inside `@modules-fm/orpc`.
 */

import { handleRequest } from '@modules-fm/orpc/server';

export const GET = handleRequest;
export const POST = handleRequest;
export const HEAD = handleRequest;
