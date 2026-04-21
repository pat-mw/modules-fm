import { getUser, signOut } from '@modules-fm/auth/server';
import { Button } from '@modules-fm/ui/components/button';

export const metadata = { title: 'Dashboard · modules.fm' };

/**
 * Placeholder dashboard home. Just proves the auth gate works and the
 * sign-out flow round-trips. Real dashboard surfaces (pages, modules,
 * domains, theme, settings) ship with their respective scratchpads.
 */
export default async function DashboardHome() {
  const user = await getUser();

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <div className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Signed in as <span className="font-mono">{user?.email}</span>.
        </p>
      </div>
      <p className="text-muted-foreground mt-6 text-sm">
        Pages, modules, domains, theme, and settings will live here.
        Bootstrap shell only — no functional UI yet.
      </p>
      <form action={async () => { 'use server'; await signOut('/'); }}>
        <Button type="submit" variant="outline" className="mt-6">
          Sign out
        </Button>
      </form>
    </main>
  );
}
