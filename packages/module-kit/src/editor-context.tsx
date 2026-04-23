'use client';

/**
 * Shared React context that hands the page-builder's oRPC client down
 * into every block's `Editor` component.
 *
 * ### Why
 *
 * Some Editors need tenant-scoped data the module itself doesn't ship
 * with — e.g. the `links` module's LinkTree editor shows a dropdown
 * of the artist's other pages so an item's URL can resolve to an
 * internal path like `/about`. The list of pages lives on the core
 * `pages` router, not in the module.
 *
 * ### Why React context, not a prop
 *
 * Prop-drilling through `BlockEditorProps` would force every future
 * Editor — even block-only trivial ones like hero — to forward the
 * prop or opt out. A context Editors can optionally consume keeps
 * the `{ config, onChange }` contract clean. Editors that don't need
 * the client (hero today, most future content blocks) never see it.
 *
 * ### Why module-kit, not module-specific
 *
 * Editor-side actions that aren't specific to one module (page
 * listing for pickers, asset picking, future tenant-scoped lookups)
 * belong on shared surfaces — not duplicated per module. Individual
 * modules can use the shared client instead of each module shipping
 * its own oRPC client instance.
 *
 * ### Consumer
 *
 * `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/inspector.tsx`
 * wraps `<def.Editor />` with `<EditorOrpcProvider value={client}>`
 * so Editors can call `useEditorOrpc()` to reach the core router.
 */

import {
  createContext,
  useContext,
  type ReactNode,
} from 'react';

import type { RouterClient } from '@orpc/server';

import type { CoreRouter } from '@modules-fm/orpc';

export type EditorOrpcClient = RouterClient<CoreRouter>;

const EditorOrpcContext = createContext<EditorOrpcClient | null>(null);

export function EditorOrpcProvider({
  client,
  children,
}: {
  client: EditorOrpcClient;
  children: ReactNode;
}) {
  return (
    <EditorOrpcContext.Provider value={client}>
      {children}
    </EditorOrpcContext.Provider>
  );
}

/**
 * Non-throwing accessor — returns `null` when called outside the
 * builder (e.g. if a module author wires an Editor into a one-off
 * Storybook preview). Editors that genuinely need the client should
 * either gate their advanced UI on `client != null` or call
 * `useEditorOrpcOrThrow()` below.
 */
export function useEditorOrpc(): EditorOrpcClient | null {
  return useContext(EditorOrpcContext);
}

export function useEditorOrpcOrThrow(): EditorOrpcClient {
  const client = useContext(EditorOrpcContext);
  if (!client) {
    throw new Error(
      'useEditorOrpcOrThrow() must be called inside <EditorOrpcProvider>',
    );
  }
  return client;
}
