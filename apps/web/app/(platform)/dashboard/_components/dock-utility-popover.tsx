'use client';

/**
 * Dock-mode overflow surface — the affordances the sidebar's
 * `SidebarHeader` (View Site) + `SidebarFooter` (email, sign out)
 * + admin link host but that don't fit inside a 5-cell Spotlight
 * Navbar. Anchored to the right of the dock cluster.
 */

import Link from 'next/link';
import { ExternalLink, LogOut, MoreHorizontal, Shield } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@modules-fm/ui/components/popover';

import { viewSiteUrl } from './nav-items';
import { signOutAction } from './sign-out-action';

type DockUtilityPopoverProps = {
  tenant: { slug: string; primaryDomain: string | null } | null;
  userEmail: string | null;
  isPlatformAdmin: boolean;
};

export function DockUtilityPopover({
  tenant,
  userEmail,
  isPlatformAdmin,
}: DockUtilityPopoverProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 rounded-full"
          aria-label="More dashboard actions"
        >
          <MoreHorizontal className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={8}
        className="w-56 p-2"
      >
        {userEmail ? (
          <div
            className="text-muted-foreground truncate px-2 py-1.5 font-mono text-xs"
            title={userEmail}
          >
            {userEmail}
          </div>
        ) : null}

        {tenant ? (
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="w-full justify-start gap-2"
          >
            <a href={viewSiteUrl(tenant)} target="_blank" rel="noreferrer">
              <ExternalLink className="size-4" />
              <span>View site</span>
            </a>
          </Button>
        ) : null}

        {isPlatformAdmin ? (
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="w-full justify-start gap-2"
          >
            <Link href="/admin">
              <Shield className="size-4" />
              <span>Admin</span>
            </Link>
          </Button>
        ) : null}

        <form action={signOutAction}>
          <Button
            type="submit"
            variant="ghost"
            size="sm"
            className="w-full justify-start gap-2"
          >
            <LogOut className="size-4" />
            <span>Sign out</span>
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
