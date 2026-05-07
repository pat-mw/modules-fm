/**
 * `/share/<shareId>` — anonymous share-link resolver page.
 *
 * Slice I (`scratchpads/stream/update_16_streaming-spec.md` §6).
 *
 * This file is a thin shim — the resolver logic lives inside the
 * stream module at `packages/modules/src/stream/routes/SharePage.tsx`
 * so the module owns its own route. We mount it here at the
 * platform level (every tenant host gets `/share/*` automatically)
 * because it's not a module-contributed route in the
 * `MODULE_REGISTRY` sense; share-link URLs aren't behind the
 * module's `mountPath` (`/music`).
 */

export { SharePage as default } from '@modules-fm/modules/stream/routes';
