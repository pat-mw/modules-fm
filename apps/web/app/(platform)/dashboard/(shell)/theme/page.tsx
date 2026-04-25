import { headers as nextHeaders } from 'next/headers';

import { clientEnv } from '@modules-fm/env/client';
import { createServerCaller } from '@modules-fm/orpc/client/server';

import { ThemeEditor, type InitialTheme } from './_components/theme-editor';
import type { PreviewPage } from './_components/site-preview-panel';

export const metadata = { title: 'Theme · modules.fm' };

/**
 * `/dashboard/theme` — artist-facing theme editor.
 *
 * Loads (1) the current tenant's `theme` JSONB, (2) the tenant's
 * published pages list (for the live-preview page picker), and
 * builds (3) the tenant origin the iframe points at (dev:
 * `http://<slug>.localhost:<port>`; prod: tenant subdomain or
 * primary custom domain). Hands it all to `<ThemeEditor>`.
 *
 * The editor owns in-progress state and debounces saves through
 * the `updateTheme` server action, which wraps the
 * `tenants.updateTheme` oRPC procedure — validation + cache
 * busting happen there.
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

  const initialTheme: InitialTheme = {
    vars: (tenant.theme as { vars?: InitialTheme['vars'] } | null)?.vars ?? {},
  };

  const pages: PreviewPage[] = rawPages
    .filter((p) => p.status === 'published')
    .map((p) => ({ id: p.id, slug: p.slug, title: p.title }));

  const tenantOrigin = buildTenantOrigin(
    first.tenant.slug,
    first.tenant.primaryDomain,
    clientEnv.NEXT_PUBLIC_APP_URL,
    clientEnv.NEXT_PUBLIC_ROOT_DOMAIN,
  );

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
        tenantOrigin={tenantOrigin}
      />
    </div>
  );
}

/**
 * Build the origin the preview iframe points at. Mirrors the
 * `liveUrl` convention in `apps/web/app/(platform)/dashboard/pages/[pageId]/page.tsx`
 * (which is tested + in use). Dev uses `<slug>.localhost:<port>`;
 * prod prefers a verified custom domain, falls back to the
 * canonical subdomain.
 */
function buildTenantOrigin(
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
