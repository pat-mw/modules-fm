'use client';

/**
 * Client-side provider mounted once at the dashboard layout. Hands the
 * per-app oRPC HTTP client (`apps/web/app/orpc.ts`, typed against
 * `AppRouter` from `@modules-fm/router`) to every module-contributed
 * surface in the dashboard subtree:
 *   - Block Editors (rendered inside the page-builder inspector).
 *   - Module Manager + Settings (rendered inside `/dashboard/modules/<slug>`).
 *
 * Both consume `useModuleOrpc()` from `@modules-fm/module-kit/orpc-context`.
 *
 * The wrapper exists so the RSC dashboard layout can compose a single
 * client-side provider without itself becoming a client component.
 * `module-kit/orpc-context.tsx` has `'use client'`, so importing it
 * directly into `layout.tsx` would force the layout to be a client
 * component too — a regression on existing auth-gating logic. Wrapping
 * in this thin client file keeps the RSC layout intact.
 */

import type { ReactNode } from 'react';

import { ModuleOrpcProvider } from '@modules-fm/module-kit/orpc-context';

import { client } from '../../../orpc';

export function DashboardOrpcProvider({ children }: { children: ReactNode }) {
  return <ModuleOrpcProvider client={client}>{children}</ModuleOrpcProvider>;
}
