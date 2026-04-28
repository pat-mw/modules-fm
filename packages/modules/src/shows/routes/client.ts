/**
 * Client-only route components for the `shows` module.
 *
 * Lives in a separate barrel from `./index.ts` because the
 * generated `error.tsx` shim is a `'use client'` component, and
 * importing it from `./index` would pull the server-only route
 * components (`ShowsIndex`, `ShowPage`) into the client bundle.
 * Their import graph reaches `revalidateTag` / `resolveTenant`,
 * which webpack rejects in client contexts.
 *
 * The codegen for the `error` slot routes through this barrel; the
 * `loading` slot continues to read from `./index` because Next.js
 * loading components are server-renderable by default.
 *
 * Same dual-import pattern that worked for `MODULE_REGISTRY` vs
 * `SERVER_BLOCK_LOADERS` (architecture spec §6) and for the shows
 * module's `routes/index.ts` (server) vs the future `error.tsx`
 * (client) split.
 */

export { ShowDetailError } from './ShowDetailError';
