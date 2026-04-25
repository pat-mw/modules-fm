import Link from 'next/link';
import { ExternalLink, LogOut } from 'lucide-react';

import { signOut } from '@modules-fm/auth/server';
import { clientEnv } from '@modules-fm/env/client';
import { Button } from '@modules-fm/ui/components/button';

import { SidebarNav } from './sidebar-nav';

type SidebarProps = {
  tenant: { slug: string; name: string; primaryDomain: string | null } | null;
  userEmail: string | null;
  isPlatformAdmin: boolean;
  moduleCount: number;
};

/**
 * Build a visit-the-tenant-site URL. In dev the app URL is
 * `http://localhost:3000`, and `*.localhost` resolves to 127.0.0.1, so
 * `http://{slug}.localhost:3000` is valid. In prod we prefer the tenant's
 * configured `primaryDomain`, otherwise fall back to
 * `https://{slug}.{NEXT_PUBLIC_ROOT_DOMAIN}`.
 */
function viewSiteUrl(tenant: { slug: string; primaryDomain: string | null }) {
  const appUrl = new URL(clientEnv.NEXT_PUBLIC_APP_URL);
  if (appUrl.hostname === 'localhost' || appUrl.hostname.endsWith('.localhost')) {
    const port = appUrl.port ? `:${appUrl.port}` : '';
    return `${appUrl.protocol}//${tenant.slug}.localhost${port}`;
  }
  if (tenant.primaryDomain) return `https://${tenant.primaryDomain}`;
  return `https://${tenant.slug}.${clientEnv.NEXT_PUBLIC_ROOT_DOMAIN}`;
}

export function Sidebar({
  tenant,
  userEmail,
  isPlatformAdmin,
  moduleCount,
}: SidebarProps) {
  return (
    <aside className="bg-card fixed top-0 left-0 z-30 flex h-dvh w-60 shrink-0 flex-col border-r">
      <div className="border-b px-5 py-4">
        <Link href="/dashboard" className="block">
          <div className="text-sm font-semibold tracking-tight">modules.fm</div>
          {tenant ? (
            <div className="text-muted-foreground mt-0.5 truncate text-xs">
              {tenant.name}
            </div>
          ) : null}
        </Link>
        {tenant ? (
          <a
            href={viewSiteUrl(tenant)}
            target="_blank"
            rel="noreferrer"
            className="text-muted-foreground hover:text-foreground mt-2 inline-flex items-center gap-1 text-xs"
          >
            View site
            <ExternalLink className="size-3" />
          </a>
        ) : null}
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        <SidebarNav
          isPlatformAdmin={isPlatformAdmin}
          moduleCount={moduleCount}
        />
      </div>

      <div className="border-t px-3 py-3">
        {userEmail ? (
          <div
            className="text-muted-foreground truncate px-2 pb-2 font-mono text-xs"
            title={userEmail}
          >
            {userEmail}
          </div>
        ) : null}
        <form
          action={async () => {
            'use server';
            await signOut('/');
          }}
        >
          <Button
            type="submit"
            variant="ghost"
            size="sm"
            className="text-muted-foreground w-full justify-start"
          >
            <LogOut className="size-4" />
            Sign out
          </Button>
        </form>
      </div>
    </aside>
  );
}
