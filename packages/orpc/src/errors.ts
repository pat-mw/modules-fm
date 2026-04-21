/**
 * Error helpers.
 *
 * oRPC ships `ORPCError` which any procedure can throw. We re-export it
 * so call sites don't have to depend on `@orpc/client` directly, and add
 * a couple of convenience factories for the codes used across the core
 * routers. Custom error maps (typed errors per procedure) are not in
 * scope for the bootstrap — every thrown error is an `ORPCError` with
 * one of the codes below.
 */

export { ORPCError, isDefinedError, safe } from '@orpc/client';

import { ORPCError } from '@orpc/client';

/**
 * Thrown by procedures whose implementation is deferred to a later
 * update. Catches on the client surface as
 * `{ code: 'NOT_IMPLEMENTED' }` so apps/web can render a friendly
 * "coming soon" rather than a 500.
 */
export function notImplemented(message = 'Not implemented yet'): ORPCError<'NOT_IMPLEMENTED', undefined> {
  return new ORPCError('NOT_IMPLEMENTED', { message });
}

export function unauthorized(message = 'Authentication required'): ORPCError<'UNAUTHORIZED', undefined> {
  return new ORPCError('UNAUTHORIZED', { message });
}

export function forbidden(message = 'Forbidden'): ORPCError<'FORBIDDEN', undefined> {
  return new ORPCError('FORBIDDEN', { message });
}

export function notFound(message = 'Not found'): ORPCError<'NOT_FOUND', undefined> {
  return new ORPCError('NOT_FOUND', { message });
}

export function badRequest(message = 'Bad request'): ORPCError<'BAD_REQUEST', undefined> {
  return new ORPCError('BAD_REQUEST', { message });
}

export function conflict(message = 'Conflict'): ORPCError<'CONFLICT', undefined> {
  return new ORPCError('CONFLICT', { message });
}
