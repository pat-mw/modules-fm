'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Blocks,
  FileText,
  Globe,
  LayoutDashboard,
  Palette,
  Settings,
  Shield,
  type LucideIcon,
} from 'lucide-react';

import { cn } from '@modules-fm/ui/lib/utils';

type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** If set, look up this key on the `counts` prop and render as a badge. */
  countKey?: 'modules';
};

const ITEMS: NavItem[] = [
  { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Pages', href: '/dashboard/pages', icon: FileText },
  {
    label: 'Modules',
    href: '/dashboard/modules',
    icon: Blocks,
    countKey: 'modules',
  },
  { label: 'Domains', href: '/dashboard/domains', icon: Globe },
  { label: 'Theme', href: '/dashboard/theme', icon: Palette },
  { label: 'Settings', href: '/dashboard/settings', icon: Settings },
];

const ADMIN_ITEM: NavItem = {
  label: 'Admin',
  href: '/admin',
  icon: Shield,
};

/**
 * Active match: exact for `/dashboard` (otherwise Overview would light
 * up on every child route), prefix for everything else.
 */
function isActive(pathname: string, href: string) {
  if (href === '/dashboard') return pathname === '/dashboard';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav({
  isPlatformAdmin,
  moduleCount,
}: {
  isPlatformAdmin: boolean;
  moduleCount: number;
}) {
  const pathname = usePathname();
  const counts = { modules: moduleCount };
  return (
    <nav className="flex flex-col gap-0.5">
      {ITEMS.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;
        const count = item.countKey ? counts[item.countKey] : undefined;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors',
              active
                ? 'bg-accent text-accent-foreground font-medium'
                : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
            )}
          >
            <Icon className="size-4" />
            <span className="flex-1">{item.label}</span>
            {typeof count === 'number' && count > 0 ? (
              <span
                className={cn(
                  'inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-medium',
                  active
                    ? 'bg-background/60 text-foreground'
                    : 'bg-muted text-muted-foreground',
                )}
              >
                {count}
              </span>
            ) : null}
          </Link>
        );
      })}

      {isPlatformAdmin ? (
        <>
          <div className="border-border/60 my-2 border-t" />
          <Link
            href={ADMIN_ITEM.href}
            className={cn(
              'flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors',
              pathname.startsWith('/admin')
                ? 'bg-accent text-accent-foreground font-medium'
                : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
            )}
          >
            <ADMIN_ITEM.icon className="size-4" />
            {ADMIN_ITEM.label}
          </Link>
        </>
      ) : null}
    </nav>
  );
}
