import Link from 'next/link';
import { headers as nextHeaders } from 'next/headers';
import { FileText } from 'lucide-react';

import { clientEnv } from '@modules-fm/env/client';
import { createServerCaller } from '@modules-fm/orpc/client/server';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@modules-fm/ui/components/table';

import { CreatePageDialog } from './_components/create-page-dialog';
import { DirtyPill } from './_components/dirty-pill';
import { formatRelativeTime } from './_components/relative-time';
import { PageStatusPill } from './_components/status-pill';

export const metadata = { title: 'Pages · modules.fm' };

/**
 * `/dashboard/pages` — a table of the tenant's pages with whole-row
 * click through to the builder at `/dashboard/pages/<id>`. New-page
 * creation lives in a dialog; the server action redirects into the
 * freshly-built page when the insert succeeds.
 *
 * List vs builder source-of-truth: this page reads `pages.list()` —
 * the DB is canonical. The builder's palette reads `MODULE_REGISTRY`
 * (code is canonical there). See `update_01.md` ground rules.
 */
export default async function DashboardPagesList() {
  const incoming = await nextHeaders();
  const pre = await createServerCaller(incoming);
  const myTenants = await pre.tenants.listMine();
  const first = myTenants[0];

  if (!first) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-8 py-10">
        <h1 className="text-3xl font-semibold tracking-tight">Pages</h1>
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
  const rows = await caller.pages.list();

  const sorted = [...rows].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );

  const primaryHost =
    first.tenant.primaryDomain ??
    `${first.tenant.slug}.${clientEnv.NEXT_PUBLIC_ROOT_DOMAIN}`;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6 md:px-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="space-y-1">
          <p className="text-muted-foreground font-mono text-xs tracking-[0.2em] uppercase">
            § Pages
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Your pages</h1>
          <p className="text-muted-foreground text-sm">
            Every page renders at{' '}
            <span className="font-mono">{primaryHost}</span> + its slug.
          </p>
        </div>
        <CreatePageDialog
          existingPages={sorted.map((r) => ({
            id: r.id,
            slug: r.slug,
            title: r.title,
          }))}
        />
      </header>

      {sorted.length === 0 ? (
        <div className="border-border/60 bg-card/40 rounded-lg border p-10 text-center">
          <FileText className="text-muted-foreground/60 mx-auto size-8" />
          <p className="mt-3 text-sm font-medium">No pages yet</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Click <span className="font-medium">New page</span> above to create
            your first one.
          </p>
        </div>
      ) : (
        <>
          {/*
            Mobile (<md:): card list. The shadcn Table primitive wraps in
            `overflow-x-auto`, which the workstream rejected as a safety net
            (update_04 user decisions). Folding to a card stack lets the
            tenant scan rows without horizontal scroll.
          */}
          <ul className="space-y-3 md:hidden">
            {sorted.map((row) => (
              <li key={row.id}>
                <Link
                  href={`/dashboard/pages/${row.id}`}
                  className="border-border/60 bg-card/40 hover:bg-card/70 flex items-start gap-3 rounded-lg border p-4 transition-colors"
                >
                  <span className="bg-muted text-muted-foreground mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-md">
                    <FileText className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-baseline gap-2">
                      <span className="truncate font-medium">{row.title}</span>
                    </div>
                    <div className="text-muted-foreground flex items-baseline gap-2 font-mono text-xs">
                      <span className="truncate">
                        {row.slug === 'home' ? '/' : `/${row.slug}`}
                      </span>
                      {row.slug === 'home' ? (
                        <span className="text-muted-foreground/70 text-[10px] tracking-wider uppercase">
                          home
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <PageStatusPill status={row.status} />
                      <DirtyPill pageId={row.id} />
                      <span className="text-muted-foreground ml-auto text-xs">
                        {formatRelativeTime(row.updatedAt)}
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          <div className="border-border/60 bg-card/40 hidden overflow-hidden rounded-lg border md:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="h-11 pl-4 text-[10px] tracking-[0.2em] uppercase">
                    Title
                  </TableHead>
                  <TableHead className="h-11 text-[10px] tracking-[0.2em] uppercase">
                    Slug
                  </TableHead>
                  <TableHead className="h-11 text-[10px] tracking-[0.2em] uppercase">
                    Status
                  </TableHead>
                  <TableHead className="h-11 pr-4 text-[10px] tracking-[0.2em] uppercase">
                    Last edited
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((row) => (
                  <TableRow key={row.id} className="group">
                    <TableCell className="pl-4">
                      <Link
                        href={`/dashboard/pages/${row.id}`}
                        className="flex items-center gap-3 py-1 font-medium"
                      >
                        <span className="bg-muted text-muted-foreground group-hover:text-foreground inline-flex size-7 items-center justify-center rounded-md">
                          <FileText className="size-3.5" />
                        </span>
                        {row.title}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/dashboard/pages/${row.id}`}
                        className="text-muted-foreground group-hover:text-foreground flex items-baseline gap-2 py-1 font-mono text-xs"
                      >
                        <span>
                          {row.slug === 'home' ? '/' : `/${row.slug}`}
                        </span>
                        {row.slug === 'home' ? (
                          <span className="text-muted-foreground/70 text-[10px] tracking-wider uppercase">
                            home
                          </span>
                        ) : null}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/dashboard/pages/${row.id}`}
                        className="flex items-center gap-2 py-1"
                      >
                        <PageStatusPill status={row.status} />
                        <DirtyPill pageId={row.id} />
                      </Link>
                    </TableCell>
                    <TableCell className="pr-4">
                      <Link
                        href={`/dashboard/pages/${row.id}`}
                        className="text-muted-foreground group-hover:text-foreground block py-1 text-sm"
                      >
                        {formatRelativeTime(row.updatedAt)}
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}
