'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, Blocks, LayoutDashboard, Users } from 'lucide-react';

import { cn } from '@modules-fm/ui/lib/utils';

type NavItem = { label: string; href: string; icon: typeof LayoutDashboard };

const ITEMS: NavItem[] = [
  { label: 'Overview', href: '/admin', icon: LayoutDashboard },
  { label: 'Modules', href: '/admin/modules', icon: Blocks },
  { label: 'Tenants', href: '/admin/tenants', icon: Users },
];

function isActive(pathname: string, href: string) {
  if (href === '/admin') return pathname === '/admin';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav() {
  const pathname = usePathname();
  return (
    <header className="bg-card sticky top-0 z-10 border-b">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-8">
        <Link
          href="/admin"
          className="flex items-center gap-2 text-sm font-semibold tracking-tight"
        >
          <span className="bg-primary/10 text-primary rounded px-1.5 py-0.5 font-mono text-xs">
            admin
          </span>
          <span className="text-muted-foreground">modules.fm</span>
        </Link>

        <nav className="flex items-center gap-1">
          {ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors',
                  active
                    ? 'bg-accent text-accent-foreground font-medium'
                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                )}
              >
                <Icon className="size-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <Link
          href="/dashboard"
          className="text-muted-foreground hover:text-foreground ml-auto inline-flex items-center gap-1 text-xs"
        >
          <ArrowLeft className="size-3" />
          Back to dashboard
        </Link>
      </div>
    </header>
  );
}
