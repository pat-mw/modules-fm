import { headers as nextHeaders } from 'next/headers';

import { clientEnv } from '@modules-fm/env/client';
import { createServerCaller } from '@modules-fm/orpc/client/server';
import { resolveTenant } from '@modules-fm/tenant';

import { ThemeEditor, type InitialTheme } from './_components/theme-editor';
import type {
  PreviewPage,
  PreviewPageData,
} from './_components/inline-site-preview-panel';
import type {
  BuilderBlock,
  PageMeta,
} from '../../pages/[pageId]/_components/builder-types';

export const metadata = { title: 'Theme · modules.fm' };

/**
 * `/dashboard/theme` — artist-facing theme editor.
 *
 * Loads:
 *   1. The current tenant's `theme` JSONB (including `defaultMode`).
 *   2. The tenant's published pages list (page-picker source).
 *   3. The first published page's blocks + meta — seeds the inline
 *      preview's default render so it paints synchronously without
 *      a client round-trip.
 *   4. The fully-resolved `ResolvedTenant` (same shape the public
 *      tenant route uses), required by block render components.
 *   5. The saved-theme `liveUrl` (no `?theme-preview=1` since the
 *      bridge is gone — there's just one path to the live site).
 *
 * The editor owns in-progress state via `themeDraftCollection`
 * (TanStack DB + localStorage). Save fires the `commitTheme`
 * server action — validation and cache busting live in the
 * `tenants.updateTheme` oRPC procedure.
 */
export default async function DashboardTheme() {
  const incoming = await nextHeaders();
  const pre = await createServerCaller(incoming);
  const myTenants = await pre.tenants.listMine();
  const first = myTenants[0];

  if (!first) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-8 py-10">
        <h1 className="text-3xl font-semibold tracking-tight">Theme</h1>
        <p className="text-muted-foreground text-sm">
          You&apos;re not a member of any tenant yet. Run{' '}
          <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">
            pnpm db:seed
          </code>
          .
        </p>
      </div>
    );
  }

  const scoped = new Headers(incoming);
  scoped.set('x-tenant-id', first.tenant.id);
  const caller = await createServerCaller(scoped);

  const [{ tenant }, rawPages] = await Promise.all([
    caller.tenants.get(),
    caller.pages.list(),
  ]);

  const themeJson = tenant.theme as
    | (InitialTheme & { defaultMode?: 'light' | 'dark' })
    | null;
  const initialTheme: InitialTheme = {
    vars: themeJson?.vars ?? {},
    defaultMode: themeJson?.defaultMode ?? 'light',
  };

  const publishedPages = rawPages.filter((p) => p.status === 'published');
  const sortedPages = [...publishedPages].sort((a, b) => {
    if (a.slug === 'home') return -1;
    if (b.slug === 'home') return 1;
    return a.title.localeCompare(b.title);
  });

  const pages: PreviewPage[] = sortedPages.map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
  }));

  // Resolve the full tenant shape for the inline preview's block
  // renderers — same canonical-host construction the page-builder
  // preview uses. Falls through to the editor without the live
  // preview if anything blocks (e.g. the tenant resolver can't
  // find the host in dev for an unseeded tenant).
  const canonicalHost = `${first.tenant.slug}.${clientEnv.NEXT_PUBLIC_ROOT_DOMAIN}`;
  const resolvedTenant = await resolveTenant(canonicalHost);

  const liveUrl = buildLiveUrl(
    first.tenant.slug,
    first.tenant.primaryDomain,
    clientEnv.NEXT_PUBLIC_APP_URL,
    clientEnv.NEXT_PUBLIC_ROOT_DOMAIN,
  );

  let defaultPageId: string | null = null;
  let defaultPageData: PreviewPageData | null = null;
  if (resolvedTenant && sortedPages.length > 0) {
    const firstPage = sortedPages[0]!;
    defaultPageId = firstPage.id;
    const blocks = await caller.pageBlocks
      .listForPage({ pageId: firstPage.id })
      .catch(() => [] as Awaited<ReturnType<typeof caller.pageBlocks.listForPage>>);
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
    const fallbackPage: PageMeta = {
      id: firstPage.id,
      slug: firstPage.slug,
      title: firstPage.title,
      status: firstPage.status,
      publishedAt: null,
      updatedAt: new Date().toISOString(),
    };
    defaultPageData = { page: fallbackPage, blocks: sortedBlocks };
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-8 py-10">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Theme</h1>
        <p className="text-muted-foreground text-sm">
          Override any shadcn variable. Unspecified keys inherit the defaults.
          Edits stay on this device until you click Save.
        </p>
      </header>

      <ThemeEditor
        tenantId={first.tenant.id}
        initialTheme={initialTheme}
        pages={pages}
        defaultPageId={defaultPageId}
        defaultPageData={defaultPageData}
        tenant={resolvedTenant ?? fallbackTenant(first.tenant.id, first.tenant.slug, first.tenant.name)}
        liveUrl={liveUrl}
      />
    </div>
  );
}

/**
 * Build the live tenant URL the "Open live" link points at. Mirrors
 * `liveUrl` in the page-builder. Dev: `<slug>.localhost:<port>`.
 * Prod: verified custom domain, falling back to canonical subdomain.
 */
function buildLiveUrl(
  slug: string,
  primaryDomain: string | null,
  appUrl: string,
  rootDomain: string,
): string {
  const parsed = new URL(appUrl);
  const isLocalhost =
    parsed.hostname === 'localhost' || parsed.hostname.endsWith('.localhost');
  if (isLocalhost) {
    return `${parsed.protocol}//${slug}.localhost${parsed.port ? `:${parsed.port}` : ''}`;
  }
  if (primaryDomain) return `https://${primaryDomain}`;
  return `https://${slug}.${rootDomain}`;
}

/**
 * Last-resort tenant shape if `resolveTenant` couldn't find the
 * host in dev (e.g. seed missed). Block renderers expect the full
 * `ResolvedTenant`; rather than 500 the editor surface, we hand
 * back a minimal stub. The live tab won't render anyway because
 * `defaultPageData` will be null in this branch.
 */
function fallbackTenant(id: string, slug: string, name: string) {
  return {
    id,
    slug,
    name,
    enabledModules: [] as string[],
    settings: {},
    theme: {},
    primaryDomain: null,
    status: 'active' as const,
  } as unknown as import('@modules-fm/orpc').ResolvedTenant;
}
