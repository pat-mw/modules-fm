import { Separator } from '@modules-fm/ui/components/separator';
import { SidebarTrigger } from '@modules-fm/ui/components/sidebar';

/**
 * Top header for the dashboard shell. Hosts the sidebar toggle on every
 * page (mobile + desktop, per the mobile-optimisation kickoff: the
 * sidebar must be collapsible on every page on desktop, and on mobile
 * the trigger opens it as an off-canvas drawer).
 *
 * Sticky so it stays visible when child routes scroll their content.
 * Page-specific titles still live inside each page's body — the header
 * only owns the trigger affordance.
 */
export function ShellHeader() {
  return (
    <header className="bg-background sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 border-b px-3">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="h-4" />
    </header>
  );
}
