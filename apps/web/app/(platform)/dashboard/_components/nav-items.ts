/**
 * Shared nav item registry — consumed by both `<AppSidebar>` (sidebar
 * chrome) and the dock chrome's Spotlight Navbar so the two stay in
 * sync without duplicating the literal. Adding a nav item is a
 * one-line append here.
 */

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

import { clientEnv } from '@modules-fm/env/client';

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /**
   * When set, the corresponding count from the consumer's
   * `counts` map renders as a badge (e.g. enabled-modules count
   * next to "Modules").
   */
  countKey?: 'modules';
};

export const NAV_ITEMS: NavItem[] = [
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

export const ADMIN_ITEM: NavItem = {
  label: 'Admin',
  href: '/admin',
  icon: Shield,
};

/**
 * Active-route check that matches the existing sidebar behaviour:
 * `/dashboard` only matches an exact pathname (so it isn't always
 * active under any /dashboard/* page); deeper routes match either
 * exactly or as a path prefix.
 */
export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === '/dashboard') return pathname === '/dashboard';
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Resolve the user-visible URL for "View site". Mirrors how the host
 * router routes tenant requests:
 *   - localhost dev: `<slug>.localhost:<port>`
 *   - tenant has primaryDomain: `https://<domain>`
 *   - otherwise: `https://<slug>.<root-domain>`
 */
export function viewSiteUrl(tenant: {
  slug: string;
  primaryDomain: string | null;
}): string {
  const appUrl = new URL(clientEnv.NEXT_PUBLIC_APP_URL);
  if (
    appUrl.hostname === 'localhost' ||
    appUrl.hostname.endsWith('.localhost')
  ) {
    const port = appUrl.port ? `:${appUrl.port}` : '';
    return `${appUrl.protocol}//${tenant.slug}.localhost${port}`;
  }
  if (tenant.primaryDomain) return `https://${tenant.primaryDomain}`;
  return `https://${tenant.slug}.${clientEnv.NEXT_PUBLIC_ROOT_DOMAIN}`;
}
