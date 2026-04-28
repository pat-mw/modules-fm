import Link from 'next/link';
import { headers as nextHeaders } from 'next/headers';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

import { getModule } from '@modules-fm/modules/registry';
import { createServerCaller } from '@modules-fm/orpc/client/server';
import { Button } from '@modules-fm/ui/components/button';

import { disableModule, enableModule } from '../_actions';
import { CapabilityBadges } from '../_components/capability-badges';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ moduleSlug: string }>;
}) {
  const { moduleSlug } = await params;
  const mod = getModule(moduleSlug);
  return { title: mod ? `${mod.manifest.name} · Modules · modules.fm` : 'Module · modules.fm' };
}

export default async function DashboardModuleDetail({
  params,
}: {
  params: Promise<{ moduleSlug: string }>;
}) {
  const { moduleSlug } = await params;
  const mod = getModule(moduleSlug);
  if (!mod) notFound();

  const incoming = await nextHeaders();
  const pre = await createServerCaller(incoming);
  const myTenants = await pre.tenants.listMine();
  const first = myTenants[0];
  if (!first) notFound();

  const scoped = new Headers(incoming);
  scoped.set('x-tenant-id', first.tenant.id);
  const caller = await createServerCaller(scoped);
  const [enabledRows, catalogRows] = await Promise.all([
    caller.tenantModules.list(),
    caller.tenantModules.catalog(),
  ]);
  const enabledRow = enabledRows.find((r) => r.moduleSlug === moduleSlug);
  const enabled = enabledRow !== undefined;
  const catalogStatus = catalogRows.find((r) => r.slug === moduleSlug)?.status;

  const Manager = mod.dashboard?.Manager;
  const Settings = mod.dashboard?.Settings;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-8 py-10">
      <Link
        href="/dashboard/modules"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs"
      >
        <ArrowLeft className="size-3" />
        All modules
      </Link>

      <header className="space-y-2">
        <div className="flex items-center gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            {mod.manifest.name}
          </h1>
          <span className="text-muted-foreground font-mono text-xs">
            v{mod.manifest.version}
          </span>
          <span className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 font-mono text-xs">
            {mod.manifest.category}
          </span>
        </div>
        {mod.manifest.description ? (
          <p className="text-muted-foreground text-sm">
            {mod.manifest.description}
          </p>
        ) : null}
        <CapabilityBadges capabilities={mod.manifest.capabilities} />
      </header>

      {!enabled ? (
        <section className="border-border/60 bg-card space-y-3 rounded-lg border border-dashed p-6 text-center">
          {catalogStatus === 'active' ? (
            <>
              <p className="text-muted-foreground text-sm">
                This module isn&apos;t enabled for your tenant yet.
              </p>
              <form
                action={async () => {
                  'use server';
                  await enableModule(moduleSlug);
                }}
              >
                <Button type="submit">Enable</Button>
              </form>
            </>
          ) : (
            <p className="text-muted-foreground text-sm">
              {catalogStatus === 'deprecated'
                ? 'This module has been deprecated by the platform and can\u2019t be newly enabled.'
                : catalogStatus === 'hidden'
                  ? 'This module is hidden and can\u2019t be enabled right now.'
                  : 'This module isn\u2019t available yet — the platform catalog hasn\u2019t been synced.'}
            </p>
          )}
        </section>
      ) : (
        <>
          {Manager ? (
            <section className="border-border/60 bg-card rounded-lg border p-6">
              <h2 className="mb-4 text-sm font-medium">Manage</h2>
              <Manager />
            </section>
          ) : (
            <section className="border-border/60 bg-card space-y-1 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">No manager UI</p>
              <p className="text-muted-foreground text-sm">
                This module doesn&apos;t ship a manager. Its blocks appear in
                the page builder whenever it&apos;s enabled.
              </p>
            </section>
          )}

          {Settings ? (
            <section className="border-border/60 bg-card rounded-lg border p-6">
              <h2 className="mb-4 text-sm font-medium">Settings</h2>
              <Settings initialSettings={enabledRow?.settings} />
            </section>
          ) : null}

          <section className="border-border/60 flex items-center justify-between rounded-lg border p-4">
            <div className="space-y-0.5">
              <p className="text-sm font-medium">Disable this module</p>
              <p className="text-muted-foreground text-xs">
                Routes 404 and blocks stop rendering. Module-owned data is
                preserved — re-enabling restores everything.
              </p>
            </div>
            <form
              action={async () => {
                'use server';
                await disableModule(moduleSlug);
              }}
            >
              <Button type="submit" variant="outline" size="sm">
                Disable
              </Button>
            </form>
          </section>
        </>
      )}
    </div>
  );
}
