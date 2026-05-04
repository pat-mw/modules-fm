'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ExternalLink, LogOut } from 'lucide-react';

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from '@modules-fm/ui/components/sidebar';

import { SidebarModeToggle } from '@modules-fm/ui/components/sidebar-mode-toggle';

import {
  ADMIN_ITEM,
  NAV_ITEMS,
  isNavItemActive,
  viewSiteUrl,
} from './nav-items';
import { signOutAction } from './sign-out-action';

type AppSidebarProps = {
  tenant: { slug: string; name: string; primaryDomain: string | null } | null;
  userEmail: string | null;
  isPlatformAdmin: boolean;
  moduleCount: number;
};

export function AppSidebar({
  tenant,
  userEmail,
  isPlatformAdmin,
  moduleCount,
}: AppSidebarProps) {
  const pathname = usePathname();
  const counts = { modules: moduleCount };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              asChild
              tooltip={tenant?.name ?? 'modules.fm'}
            >
              <Link href="/dashboard">
                <div className="bg-sidebar-primary text-sidebar-primary-foreground flex aspect-square size-8 items-center justify-center rounded-md text-xs font-semibold">
                  m
                </div>
                <div className="flex flex-col leading-none">
                  <span className="text-sm font-semibold tracking-tight">
                    modules.fm
                  </span>
                  {tenant ? (
                    <span className="text-muted-foreground truncate text-xs">
                      {tenant.name}
                    </span>
                  ) : null}
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          {tenant ? (
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                size="sm"
                tooltip="View site"
                className="text-muted-foreground"
              >
                <a
                  href={viewSiteUrl(tenant)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink />
                  <span>View site</span>
                </a>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ) : null}
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV_ITEMS.map((item) => {
                const active = isNavItemActive(pathname, item.href);
                const Icon = item.icon;
                const count = item.countKey ? counts[item.countKey] : undefined;
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      tooltip={item.label}
                    >
                      <Link href={item.href}>
                        <Icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                    {typeof count === 'number' && count > 0 ? (
                      <SidebarMenuBadge>{count}</SidebarMenuBadge>
                    ) : null}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {isPlatformAdmin ? (
          <>
            <SidebarSeparator />
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      isActive={pathname.startsWith('/admin')}
                      tooltip={ADMIN_ITEM.label}
                    >
                      <Link href={ADMIN_ITEM.href}>
                        <ADMIN_ITEM.icon />
                        <span>{ADMIN_ITEM.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </>
        ) : null}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarModeToggle />
          </SidebarMenuItem>
          {userEmail ? (
            <SidebarMenuItem>
              <UserEmailRow email={userEmail} />
            </SidebarMenuItem>
          ) : null}
          <SidebarMenuItem>
            <form action={signOutAction}>
              <SidebarMenuButton
                type="submit"
                tooltip="Sign out"
                className="text-muted-foreground"
              >
                <LogOut />
                <span>Sign out</span>
              </SidebarMenuButton>
            </form>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}

function UserEmailRow({ email }: { email: string }) {
  const { state, isMobile } = useSidebar();
  if (state === 'collapsed' && !isMobile) return null;
  return (
    <div
      className="text-muted-foreground truncate px-2 pb-1 font-mono text-xs"
      title={email}
    >
      {email}
    </div>
  );
}
