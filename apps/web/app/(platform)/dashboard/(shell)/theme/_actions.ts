'use server';

import { revalidatePath } from 'next/cache';

import { ORPCError } from '@modules-fm/orpc';
import { callerForTenant } from '@modules-fm/orpc/caller-helpers';
import type { ThemeUpdateInput } from '@modules-fm/tenant/theme';

import type {
  BuilderBlock,
  PageMeta,
} from '../../pages/[pageId]/_components/builder-types';

/**
 * Server action for the theme editor. Thin wrapper around
 * `tenants.updateTheme` — the oRPC procedure owns validation
 * (Zod), cache busting (`bustTenantCaches`), and the DB write;
 * the action translates the Result shape the client UI expects
 * and revalidates the editor page.
 *
 * Returns the persisted theme on success so the caller can sync
 * its local-first draft (`themeDraftCollection`) to the
 * server-canonical state in one round-trip.
 */

export type CommitThemeResult =
  | {
      ok: true;
      theme: {
        vars: { light: Record<string, string>; dark: Record<string, string> };
        defaultMode: 'light' | 'dark';
        userToggleable: boolean;
      };
    }
  | { ok: false; error: string };

export async function commitTheme(
  input: ThemeUpdateInput,
): Promise<CommitThemeResult> {
  const caller = await callerForTenant();
  try {
    const result = await caller.tenants.updateTheme(input);
    revalidatePath('/dashboard/theme');
    // Revalidate the dashboard root layout too — when the tenant
    // has flipped `tenant_settings.preferences.dashboardChromeTheme`
    // ON (slice B), `dashboard/layout.tsx` reads the saved theme
    // and emits chrome-level `<style>`/`<link>` tags. Without this
    // bump, the chrome stays on the previous palette until the
    // user navigates away and back. Cheap — the dashboard layout
    // is not wrapped in `unstable_cache`.
    revalidatePath('/dashboard', 'layout');
    // The oRPC procedure returns the persisted theme. Coerce the
    // optional schemes into present-but-possibly-empty maps so the
    // client can blanket-replace its `synced` snapshot without
    // worrying about undefined branches.
    return {
      ok: true,
      theme: {
        vars: {
          light: result.theme.vars.light ?? {},
          dark: result.theme.vars.dark ?? {},
        },
        defaultMode: result.theme.defaultMode,
        userToggleable: result.theme.userToggleable,
      },
    };
  } catch (err) {
    if (err instanceof ORPCError) {
      return { ok: false, error: err.message };
    }
    if (err instanceof Error) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: 'Unknown error' };
  }
}

export type LoadPagePreviewResult =
  | { ok: true; page: PageMeta; blocks: BuilderBlock[] }
  | { ok: false; error: string };

/**
 * Server action used by `<InlineSitePreviewPanel>` when the artist
 * picks a non-default page in the preview's page picker. Resolves
 * the user's primary tenant, scopes the oRPC caller, and fetches
 * `(page, blocks)` in parallel. Going through a server action keeps
 * `x-tenant-id` plumbing entirely server-side — the browser oRPC
 * client at `apps/web/app/orpc.ts` doesn't carry tenant headers.
 */
export async function loadPagePreview(
  pageId: string,
): Promise<LoadPagePreviewResult> {
  const caller = await callerForTenant();
  try {
    const [page, blocks] = await Promise.all([
      caller.pages.getById({ pageId }),
      caller.pageBlocks.listForPage({ pageId }),
    ]);
    const meta: PageMeta = {
      id: page.id,
      slug: page.slug,
      title: page.title,
      status: page.status,
      publishedAt: page.publishedAt
        ? page.publishedAt.toISOString()
        : null,
      updatedAt: page.updatedAt.toISOString(),
    };
    const sortedBlocks: BuilderBlock[] = blocks
      .map((b) => ({
        id: b.id,
        pageId: b.pageId,
        moduleSlug: b.moduleSlug,
        blockSlug: b.blockSlug,
        moduleVersion: b.moduleVersion,
        position: b.position,
        config: b.config as Record<string, unknown>,
      }))
      .sort((a, b) => a.position - b.position);
    return { ok: true, page: meta, blocks: sortedBlocks };
  } catch (err) {
    if (err instanceof ORPCError) {
      return { ok: false, error: err.message };
    }
    if (err instanceof Error) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: 'Unknown error' };
  }
}
