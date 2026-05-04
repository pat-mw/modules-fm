import type { ReactNode } from 'react';

import { MarketingShell } from './_components/marketing-shell';
import './marketing.css';

/**
 * Layout for the public marketing surface — landing page and auth flows.
 *
 * Imports marketing.css here so the Bauhaus styles only load on these
 * routes. Dashboard, admin, and tenant microsites never see this stylesheet
 * because their layouts live outside this route group.
 *
 * The shell is a client component because the theme toggle needs state.
 */
export default function MarketingLayout({ children }: { children: ReactNode }) {
  return <MarketingShell>{children}</MarketingShell>;
}
