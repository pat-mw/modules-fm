/**
 * Schema barrel. Drizzle migrations see whatever is re-exported here.
 *
 * Core tables live in ./core. Module-owned tables (prefixed `m_<slug>_`)
 * will be re-exported from here as each module lands, e.g.:
 *
 *   export * from '@modules-fm/modules/shows/schema';
 *
 * Keep re-exports explicit — no wildcard re-exports from external packages
 * because they'd pull in non-table exports and confuse drizzle-kit.
 */

export * from './core';
