'use client';

/**
 * Shared React context that hands the per-app oRPC client down into
 * every module-contributed surface — block Editors AND dashboard
 * Manager / Settings panels.
 *
 * ### Why one provider for both
 *
 * Module surfaces have the same structural need: reach a typed oRPC
 * client without each module instantiating its own (which would mean
 * a second RPCLink per render and broken cache invalidation). One
 * provider, mounted high in the dashboard tree, covers:
 *   - Block Editors rendered inside the page-builder inspector
 *     (e.g. `links` LinkTree picker → `editor.pages.list`).
 *   - Dashboard Managers + Settings rendered inside `/dashboard/modules/<slug>`
 *     (e.g. `shows` Manager → `modules.shows.list` + mutations).
 *
 * Mount once at `apps/web/app/(platform)/dashboard/layout.tsx` so both
 * call sites inherit it from the same React subtree. The provider
 * accepts the per-app HTTP client (from `apps/web/app/orpc.ts`) which
 * is typed against the composed `AppRouter` from `@modules-fm/router`.
 *
 * ### Why React context, not a prop
 *
 * Prop-drilling through `BlockEditorProps` would force every Editor
 * — even block-only trivial ones like hero — to forward the prop or
 * opt out. A context Editors can optionally consume keeps the
 * `{ config, onChange }` contract clean. Editors that don't need the
 * client (hero today, most future content blocks) never see it.
 *
 * ### Type strategy
 *
 * The provider's `client` prop and the hook's return type are
 * generic over `TRouter` with a default of `unknown`. Modules that
 * need module-namespaced procedures cast at the call site to the
 * concrete `AppRouter` type, which is fine — the appRouter is
 * composed at the app layer and the cast is safe at runtime via
 * oRPC's structural shape. Casting locally keeps `module-kit` from
 * having to know about the app-level `AppRouter` type, preserving
 * the dep graph.
 */

import {
  createContext,
  useContext,
  type ReactNode,
} from 'react';

import type { AnyRouter, RouterClient } from '@orpc/server';

export type ModuleOrpcClient<TRouter extends AnyRouter = AnyRouter> = RouterClient<TRouter>;

const ModuleOrpcContext = createContext<ModuleOrpcClient | null>(null);

export function ModuleOrpcProvider({
  client,
  children,
}: {
  client: ModuleOrpcClient;
  children: ReactNode;
}) {
  return (
    <ModuleOrpcContext.Provider value={client}>
      {children}
    </ModuleOrpcContext.Provider>
  );
}

/**
 * Non-throwing accessor — returns `null` when called outside the
 * provider (e.g. a Storybook preview or a unit test that mounts an
 * Editor in isolation). Editors / Managers that genuinely need the
 * client should either gate advanced UI on `client != null` or call
 * `useModuleOrpcOrThrow()` below.
 */
export function useModuleOrpc<TRouter extends AnyRouter = AnyRouter>(): ModuleOrpcClient<TRouter> | null {
  return useContext(ModuleOrpcContext) as ModuleOrpcClient<TRouter> | null;
}

export function useModuleOrpcOrThrow<TRouter extends AnyRouter = AnyRouter>(): ModuleOrpcClient<TRouter> {
  const client = useContext(ModuleOrpcContext);
  if (!client) {
    throw new Error(
      'useModuleOrpcOrThrow() must be called inside <ModuleOrpcProvider>',
    );
  }
  return client as ModuleOrpcClient<TRouter>;
}
