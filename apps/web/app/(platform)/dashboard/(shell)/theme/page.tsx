import { headers as nextHeaders } from 'next/headers';

import { createServerCaller } from '@modules-fm/orpc/client/server';

import { ThemeEditor, type InitialTheme } from './_components/theme-editor';

export const metadata = { title: 'Theme · modules.fm' };

/**
 * `/dashboard/theme` — artist-facing theme editor.
 *
 * Loads the current tenant's `theme` JSONB (which may be empty →
 * all shadcn defaults) and hands it to the client `<ThemeEditor>`
 * as `initialTheme`. The editor owns in-progress state and
 * debounces saves through the `updateTheme` server action, which
 * wraps the `tenants.updateTheme` oRPC procedure — validation +
 * cache busting happen there.
 *
 * The `/dashboard/theme` surface updated here replaces the
 * EmptyState placeholder that landed in mvp-surfaces/update_02.
 */
export default async function DashboardTheme() {
  const incoming = await nextHeaders();
  const pre = await createServerCaller(incoming);
  const myTenants = await pre.tenants.listMine();
  const first = myTenants[0];

  if (!first) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-8 py-10">
        <h1 className="text-3xl font-semibold tracking-tight">Theme</h1>
        <p className="text-muted-foreground text-sm">
          You&apos;re not a member of any tenant yet. Run{' '}
          <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">
            pnpm db:seed
          </code>
          .
        </p>
      </div>
    );
  }

  const scoped = new Headers(incoming);
  scoped.set('x-tenant-id', first.tenant.id);
  const caller = await createServerCaller(scoped);
  const { tenant } = await caller.tenants.get();

  // `tenant.theme` is already the JSONB shape the client expects;
  // defensively narrow to `InitialTheme` so a legacy or malformed
  // row falls through as an empty theme rather than blowing the
  // editor.
  const initialTheme: InitialTheme = {
    vars: (tenant.theme as { vars?: InitialTheme['vars'] } | null)?.vars ?? {},
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-8 py-10">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Theme</h1>
        <p className="text-muted-foreground text-sm">
          Override any shadcn variable. Unspecified keys inherit the defaults.
          Changes save automatically 500ms after you blur a field.
        </p>
      </header>

      <ThemeEditor initialTheme={initialTheme} />
    </div>
  );
}
