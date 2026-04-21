import { notFound } from 'next/navigation';

import { resolveTenant } from '@modules-fm/tenant';

/**
 * Tenant catch-all page. The full builder rendering pipeline (load page +
 * blocks, fan out to module Render components) lands with the page-builder
 * work; for now we resolve the tenant from the rewritten host segment and
 * either render a placeholder or 404.
 *
 * Why 404 on missing tenant: production hosts that don't match a row in
 * `tenants` or `custom_domains` are someone else's domain pointing at us
 * by mistake — there's nothing meaningful we could render.
 */
export default async function TenantSitePage({
  params,
}: {
  params: Promise<{ host: string; slug?: string[] }>;
}) {
  const { host, slug } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));

  if (!tenant) {
    notFound();
  }

  const pageSlug = slug?.[0] ?? 'home';

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-4xl font-bold tracking-tight">{tenant.name}</h1>
      <p className="text-muted-foreground mt-2">
        Tenant microsite placeholder — page <span className="font-mono">{pageSlug}</span>.
      </p>
      <p className="text-muted-foreground mt-6 text-sm">
        Real builder rendering arrives with the hero module
        (<span className="font-mono">scratchpads/hero-module/</span>).
      </p>
    </main>
  );
}
