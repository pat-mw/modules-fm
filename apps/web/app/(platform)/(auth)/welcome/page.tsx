import { redirect } from 'next/navigation';
import { headers as nextHeaders } from 'next/headers';

import { requireSession } from '@modules-fm/auth/server';
import { createServerCaller } from '@modules-fm/orpc/client/server';

import { AuthChrome } from '../_components/auth-chrome';
import { SubdomainPicker } from './_components/subdomain-picker';

export const metadata = { title: 'Pick your subdomain · modules.fm' };

/**
 * Step 2 of signup. Gates on session; if the caller already has a
 * tenant (repeat visit, reload after submit, etc.) we bounce to the
 * dashboard — you can only claim one subdomain today and the flow is
 * single-tenant-per-user.
 */
export default async function WelcomePage() {
  await requireSession();
  const incoming = await nextHeaders();
  const caller = await createServerCaller(incoming);
  const myTenants = await caller.tenants.listMine();
  if (myTenants.length > 0) {
    redirect('/dashboard');
  }

  return (
    <AuthChrome
      step="Welcome"
      stepNumber={2}
      heading="Pick your subdomain."
      subtitle="This is the web address for your microsite. You can add a custom domain later from the dashboard."
    >
      <SubdomainPicker />
    </AuthChrome>
  );
}
