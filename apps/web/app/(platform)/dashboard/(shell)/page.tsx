import Link from 'next/link';
import { headers as nextHeaders } from 'next/headers';
import { Blocks, FileText, Globe, Palette } from 'lucide-react';

import { createServerCaller } from '@modules-fm/orpc/client/server';

export const metadata = { title: 'Dashboard · modules.fm' };

const QUICK_LINKS = [
  {
    href: '/dashboard/pages',
    icon: FileText,
    title: 'Pages',
    description: 'Edit your site pages and arrange blocks.',
  },
  {
    href: '/dashboard/modules',
    icon: Blocks,
    title: 'Modules',
    description: 'Enable features that add blocks and routes.',
  },
  {
    href: '/dashboard/domains',
    icon: Globe,
    title: 'Domains',
    description: 'Connect a custom domain to your site.',
  },
  {
    href: '/dashboard/theme',
    icon: Palette,
    title: 'Theme',
    description: 'Colors, fonts, and logo for your site.',
  },
];

export default async function DashboardHome() {
  const incoming = await nextHeaders();
  const caller = await createServerCaller(incoming);
  const myTenants = await caller.tenants.listMine();
  const tenant = myTenants[0]?.tenant ?? null;

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-8 py-10">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Overview</h1>
        {tenant ? (
          <p className="text-muted-foreground text-sm">
            Managing <span className="font-medium">{tenant.name}</span>. Pick a
            surface below to keep building.
          </p>
        ) : (
          <p className="text-muted-foreground text-sm">
            You&apos;re not a member of any tenant yet. Run{' '}
            <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">
              pnpm db:seed
            </code>{' '}
            to create the demo tenant.
          </p>
        )}
      </header>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {QUICK_LINKS.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group border-border/60 bg-card hover:border-foreground/30 focus-visible:ring-ring flex items-start gap-3 rounded-lg border p-4 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            >
              <div className="bg-muted text-muted-foreground group-hover:text-foreground flex size-10 items-center justify-center rounded-md transition-colors">
                <Icon className="size-5" />
              </div>
              <div className="space-y-0.5">
                <div className="font-medium">{item.title}</div>
                <div className="text-muted-foreground text-sm">
                  {item.description}
                </div>
              </div>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
