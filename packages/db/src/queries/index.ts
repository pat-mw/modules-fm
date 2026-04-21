/**
 * Shared, cross-package query helpers.
 *
 * Rule of thumb: a helper belongs here only if it's used by more than
 * one consumer (e.g. both the tenant resolver and a module route). Helpers
 * that only a single place uses stay with that call site.
 *
 * Module-specific queries (e.g. loadUpcomingShows) belong in the module
 * package, not here.
 */

export * from './tenants';
export * from './pages';
