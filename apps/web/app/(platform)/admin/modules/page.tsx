import { headers as nextHeaders } from 'next/headers';

import { createServerCaller } from '@modules-fm/orpc/client/server';
import { Button } from '@modules-fm/ui/components/button';

import { setModuleStatus } from '../_actions';

export const metadata = { title: 'Admin · Modules · modules.fm' };

const STATUS_LABEL: Record<string, string> = {
  active: 'Active',
  deprecated: 'Deprecated',
  hidden: 'Hidden',
};

const STATUS_CLASS: Record<string, string> = {
  active: 'bg-green-500/10 text-green-700 dark:text-green-400',
  deprecated: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
  hidden: 'bg-muted text-muted-foreground',
};

/**
 * Module catalog administration. Source of truth for this page is the
 * DB `modules` catalog — the rows `pnpm modules:sync` maintains. A
 * module that exists in code but hasn't been sync'd yet won't appear
 * here until the next sync run; that's correct — this page is the
 * *catalog* view, not the code-registry view.
 *
 * Deprecated/hidden modules: existing `tenant_modules` rows keep
 * working (soft signal). New enables are blocked by
 * `tenantModules.enable` which guards on `modules.status === 'active'`.
 */
export default async function AdminModules() {
  const incoming = await nextHeaders();
  const caller = await createServerCaller(incoming);
  const [rows, enums] = await Promise.all([
    caller.admin.listModules(),
    caller.admin.enums(),
  ]);

  const sorted = [...rows].sort((a, b) => a.slug.localeCompare(b.slug));

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6 md:px-8">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Modules</h1>
        <p className="text-muted-foreground text-sm">
          Catalog status controls which modules tenants can newly
          enable. Already-enabled tenants keep working regardless of
          status — toggle Active / Deprecated / Hidden to shape
          discoverability.
        </p>
      </header>

      {sorted.length === 0 ? (
        <div className="border-border/60 bg-card rounded-lg border p-6 text-center">
          <p className="text-muted-foreground text-sm">
            No modules in the catalog. Run{' '}
            <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">
              pnpm modules:sync
            </code>{' '}
            to populate rows from <code className="font-mono">MODULE_REGISTRY</code>.
          </p>
        </div>
      ) : (
        <ul className="divide-border/60 border-border/60 bg-card divide-y rounded-lg border">
          {sorted.map((row) => (
            <li
              key={row.slug}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-4"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-medium">{row.name}</h2>
                  <span className="text-muted-foreground font-mono text-xs">
                    {row.slug}
                  </span>
                  <span className="text-muted-foreground font-mono text-xs">
                    v{row.version}
                  </span>
                  <span className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 font-mono text-xs">
                    {row.category}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-xs ${STATUS_CLASS[row.status] ?? ''}`}
                  >
                    {STATUS_LABEL[row.status] ?? row.status}
                  </span>
                </div>
                {row.description ? (
                  <p className="text-muted-foreground text-sm">
                    {row.description}
                  </p>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <form
                  action={async (formData: FormData) => {
                    'use server';
                    const next = formData.get('status');
                    if (
                      typeof next !== 'string' ||
                      !['active', 'deprecated', 'hidden'].includes(next)
                    ) {
                      return;
                    }
                    await setModuleStatus(
                      row.slug,
                      next as 'active' | 'deprecated' | 'hidden',
                    );
                  }}
                  className="flex items-center gap-2"
                >
                  <label className="sr-only" htmlFor={`status-${row.slug}`}>
                    Status for {row.name}
                  </label>
                  <select
                    id={`status-${row.slug}`}
                    name="status"
                    defaultValue={row.status}
                    className="border-input bg-background rounded-md border px-2 py-1 text-sm"
                  >
                    {enums.moduleStatus.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABEL[s] ?? s}
                      </option>
                    ))}
                  </select>
                  <Button type="submit" size="sm" variant="outline">
                    Update
                  </Button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
