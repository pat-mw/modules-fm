import { headers as nextHeaders } from 'next/headers';
import { notFound } from 'next/navigation';

import { clientEnv } from '@modules-fm/env/client';
import { createServerCaller } from '@modules-fm/orpc/client/server';
import { resolveTenant } from '@modules-fm/tenant';

import { computeDashboardPreviewAssetsFromSaved } from '../../../../../../lib/theme-preview';
import { PreviewCanvas } from './_components/preview-canvas';
import type {
  BuilderBlock,
  PageMeta,
  PagePickerEntry,
  ThemePreviewAssets,
} from '../_components/builder-types';

export const metadata = { title: 'Preview · modules.fm' };

/**
 * Server loader for the preview route. Resolves the signed-in user's
 * primary tenant, fetches the server-canonical page + blocks, and
 * passes them to `<PreviewCanvas>` as a fallback. The canvas prefers
 * the local draft from `pageBuilderDraftCollection` when a row exists.
 *
 * Mirrors the shape of the builder's page loader one level up —
 * deliberately, so the two views agree on "what the server says" and
 * only diverge on the draft-vs-canonical choice.
 *
 * Deliberately renders on `status === 'draft'` pages too: preview is
 * the artist's private view and `/s/[host]/…` is the public one; this
 * is the intentional divergence.
 */
export default async function PreviewPage({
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

  const [page, blocks, allPages] = await Promise.all([
    caller.pages.getById({ pageId }).catch(() => null),
    caller.pageBlocks.listForPage({ pageId }).catch(() => []),
    caller.pages.list(),
  ]);
  if (!page) notFound();

  const canonicalHost = `${first.tenant.slug}.${clientEnv.NEXT_PUBLIC_ROOT_DOMAIN}`;
  const tenant = await resolveTenant(canonicalHost);
  if (!tenant) notFound();

  const fallbackPage: PageMeta = {
    id: page.id,
    slug: page.slug,
    title: page.title,
    status: page.status,
    publishedAt: page.publishedAt ? page.publishedAt.toISOString() : null,
    updatedAt: page.updatedAt.toISOString(),
  };

  const fallbackBlocks: BuilderBlock[] = blocks.map((b) => ({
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

  const previewAssets = computeDashboardPreviewAssetsFromSaved(tenant.theme);
  const themePreview: ThemePreviewAssets = {
    css: previewAssets.css,
    fontsHref: previewAssets.fontsHref,
    isDark: previewAssets.isDark,
  };

  return (
    <PreviewCanvas
      pageId={pageId}
      fallbackPage={fallbackPage}
      fallbackBlocks={fallbackBlocks}
      pickerEntries={picker}
      tenant={tenant}
      themePreview={themePreview}
    />
  );
}
