import { headers as nextHeaders } from 'next/headers';
import { notFound } from 'next/navigation';

import { clientEnv } from '@modules-fm/env/client';
import { MODULE_REGISTRY } from '@modules-fm/modules/registry';
import { createServerCaller } from '@modules-fm/orpc/client/server';
import { resolveTenant } from '@modules-fm/tenant';

import { computeDashboardPreviewAssetsFromSaved } from '../../../../../lib/theme-preview';
import { Builder } from './_components/builder';
import type {
  BuilderBlock,
  PageMeta,
  PagePickerEntry,
  PaletteEntry,
  TenantHostInfo,
  ThemePreviewAssets,
} from './_components/builder-types';

export const metadata = { title: 'Page builder · modules.fm' };

/**
 * Server loader for the page builder. Hands the client a full payload
 * so the reducer can hydrate without a waterfall of client-side
 * queries.
 *
 * Three things deliberately DON'T cross the RSC boundary:
 *   - `MODULE_REGISTRY[slug].blocks[bSlug].Editor`
 *   - `MODULE_REGISTRY[slug].blocks[bSlug].Render`
 *   - `MODULE_REGISTRY[slug].blocks[bSlug].schema` / `default`
 * Those are React components / Zod schemas that can't be serialized.
 * The client resolves them from the registry directly (it has the
 * same module graph access via `apps/web`'s transpile config).
 */
export default async function PageBuilder({
  params,
}: {
  params: Promise<{ pageId: string }>;
}) {
  const { pageId } = await params;
  const incoming = await nextHeaders();
  const pre = await createServerCaller(incoming);
  const myTenants = await pre.tenants.listMine();
  const first = myTenants[0];
  if (!first) notFound();

  const scoped = new Headers(incoming);
  scoped.set('x-tenant-id', first.tenant.id);
  const caller = await createServerCaller(scoped);

  const [page, blocks, allPages, enabledModules] = await Promise.all([
    caller.pages.getById({ pageId }).catch(() => null),
    caller.pageBlocks.listForPage({ pageId }).catch(() => []),
    caller.pages.list(),
    caller.tenantModules.list(),
  ]);

  if (!page) notFound();

  const canonicalHost = `${first.tenant.slug}.${clientEnv.NEXT_PUBLIC_ROOT_DOMAIN}`;
  const tenantContext = await resolveTenant(canonicalHost);
  if (!tenantContext) notFound();

  const enabledSet = new Set(enabledModules.map((m) => m.moduleSlug));

  // Build palette entries from MODULE_REGISTRY ∩ enabled modules, plus
  // disabled modules from the registry (shown with an Enable action).
  // Per mockup 2, disabled modules surface their blocks (greyed) with
  // an inline Enable link in the module header.
  const palette: PaletteEntry[] = Object.entries(MODULE_REGISTRY).map(
    ([slug, mod]) => ({
      moduleSlug: slug,
      moduleName: mod.manifest.name,
      moduleDescription: mod.manifest.description ?? null,
      moduleCategory: mod.manifest.category,
      moduleEnabled: enabledSet.has(slug),
      blocks: Object.entries(mod.blocks).map(([blockSlug, def]) => ({
        blockSlug,
        name: def.name,
        subtitle: `${mod.manifest.name} block`,
      })),
    }),
  );

  const serialisedBlocks: BuilderBlock[] = blocks.map((b) => ({
    id: b.id,
    pageId: b.pageId,
    moduleSlug: b.moduleSlug,
    blockSlug: b.blockSlug,
    moduleVersion: b.moduleVersion,
    position: b.position,
    config: b.config as Record<string, unknown>,
  }));

  const sortedPages = [...allPages].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
  const picker: PagePickerEntry[] = sortedPages.map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    status: p.status,
  }));

  const pageMeta: PageMeta = {
    id: page.id,
    slug: page.slug,
    title: page.title,
    status: page.status,
    publishedAt: page.publishedAt ? page.publishedAt.toISOString() : null,
    updatedAt: page.updatedAt.toISOString(),
  };

  const appUrl = new URL(clientEnv.NEXT_PUBLIC_APP_URL);
  const isLocalhost =
    appUrl.hostname === 'localhost' || appUrl.hostname.endsWith('.localhost');
  const liveUrl = isLocalhost
    ? `${appUrl.protocol}//${first.tenant.slug}.localhost${appUrl.port ? `:${appUrl.port}` : ''}${page.slug === 'home' ? '' : `/${page.slug}`}`
    : first.tenant.primaryDomain
      ? `https://${first.tenant.primaryDomain}${page.slug === 'home' ? '' : `/${page.slug}`}`
      : `https://${canonicalHost}${page.slug === 'home' ? '' : `/${page.slug}`}`;

  const hostInfo: TenantHostInfo = {
    primaryHost:
      first.tenant.primaryDomain ??
      `${first.tenant.slug}.${clientEnv.NEXT_PUBLIC_ROOT_DOMAIN}`,
    liveUrl,
  };

  const previewAssets = computeDashboardPreviewAssetsFromSaved(
    tenantContext.theme,
  );
  const themePreview: ThemePreviewAssets = {
    css: previewAssets.css,
    fontsHref: previewAssets.fontsHref,
    isDark: previewAssets.isDark,
  };

  return (
    <Builder
      page={pageMeta}
      initialBlocks={serialisedBlocks}
      palette={palette}
      pickerEntries={picker}
      host={hostInfo}
      tenant={tenantContext}
      themePreview={themePreview}
    />
  );
}
