'use client';

/**
 * Lightweight list of existing custom domains with remove + verify
 * actions.
 *
 * Apex + `www.<apex>` rows are grouped into a single card with a
 * merged DNS table and a single Remove button that tears down both
 * rows. Grouping is derived at render time from the `domain` string,
 * so rows added before apex/www auto-pairing existed still collapse
 * correctly.
 */

import { LoaderCircle, Trash2 } from 'lucide-react';
import * as React from 'react';

import { Button } from '@modules-fm/ui/components/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@modules-fm/ui/components/card';

import { removeDomainById, verifyDomainById } from '../_actions';
import { DomainConfiguration } from './custom-domain';
import { PairedDomainConfiguration } from './paired-domain-configuration';

type Row = {
  id: string;
  domain: string;
  status: string;
  isApex: boolean | null;
  createdAt: string | Date;
};

/** apex row + its paired www row (when both are present in the list). */
type Pair = { apex: Row; www: Row };
type Entry = { kind: 'solo'; row: Row } | { kind: 'pair'; pair: Pair };

function apexOf(domain: string): string {
  const labels = domain.split('.');
  if (labels.length <= 2) return domain;
  return labels.slice(-2).join('.');
}

/**
 * Group rows by apex. An apex row paired with an exact `www.<apex>`
 * row collapses into one entry; everything else stays solo.
 */
function groupRows(rows: Row[]): Entry[] {
  const byDomain = new Map<string, Row>();
  for (const r of rows) byDomain.set(r.domain, r);

  const consumed = new Set<string>();
  const entries: Entry[] = [];

  // Sort so apex rows are considered first — a deterministic pass means
  // the card for `moodflow.ai` renders with the apex's id as its key,
  // regardless of DB insert order.
  const ordered = [...rows].sort((a, b) => {
    const apexA = a.domain === apexOf(a.domain);
    const apexB = b.domain === apexOf(b.domain);
    if (apexA !== apexB) return apexA ? -1 : 1;
    return a.domain.localeCompare(b.domain);
  });

  for (const r of ordered) {
    if (consumed.has(r.domain)) continue;
    const isApex = r.domain === apexOf(r.domain);
    if (isApex) {
      const wwwCandidate = byDomain.get(`www.${r.domain}`);
      if (wwwCandidate) {
        entries.push({ kind: 'pair', pair: { apex: r, www: wwwCandidate } });
        consumed.add(r.domain);
        consumed.add(wwwCandidate.domain);
        continue;
      }
    }
    entries.push({ kind: 'solo', row: r });
    consumed.add(r.domain);
  }

  return entries;
}

export function DomainsList({ rows }: { rows: Row[] }) {
  const [busy, setBusy] = React.useState<string | null>(null);
  const [rowState, setRowState] = React.useState<Row[]>(rows);

  if (rowState.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No custom domains yet. Add one above.
      </p>
    );
  }

  const entries = groupRows(rowState);

  return (
    <div className="space-y-4">
      {entries.map((entry) =>
        entry.kind === 'pair' ? (
          <Card key={entry.pair.apex.id}>
            <CardHeader className="flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="font-mono text-base">
                  {entry.pair.apex.domain}
                </CardTitle>
                <p className="text-muted-foreground text-xs uppercase tracking-wide">
                  {aggregateStatus(entry.pair)} · apex + www redirect
                </p>
              </div>
              <Button
                disabled={busy === entry.pair.apex.id}
                onClick={async () => {
                  setBusy(entry.pair.apex.id);
                  try {
                    await Promise.all([
                      removeDomainById(entry.pair.apex.id),
                      removeDomainById(entry.pair.www.id),
                    ]);
                    setRowState((prev) =>
                      prev.filter(
                        (r) =>
                          r.id !== entry.pair.apex.id &&
                          r.id !== entry.pair.www.id,
                      ),
                    );
                  } finally {
                    setBusy(null);
                  }
                }}
                size="sm"
                variant="outline"
              >
                {busy === entry.pair.apex.id ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                <span className="ml-2">Remove</span>
              </Button>
            </CardHeader>
            <CardContent>
              <PairedDomainConfiguration
                apex={entry.pair.apex.domain}
                apexId={entry.pair.apex.id}
                www={entry.pair.www.domain}
                wwwId={entry.pair.www.id}
              />
            </CardContent>
          </Card>
        ) : (
          <Card key={entry.row.id}>
            <CardHeader className="flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="font-mono text-base">
                  {entry.row.domain}
                </CardTitle>
                <p className="text-muted-foreground text-xs uppercase tracking-wide">
                  {entry.row.status} · {entry.row.isApex ? 'apex' : 'subdomain'}
                </p>
              </div>
              <Button
                disabled={busy === entry.row.id}
                onClick={async () => {
                  setBusy(entry.row.id);
                  try {
                    await removeDomainById(entry.row.id);
                    setRowState((prev) =>
                      prev.filter((r) => r.id !== entry.row.id),
                    );
                  } finally {
                    setBusy(null);
                  }
                }}
                size="sm"
                variant="outline"
              >
                {busy === entry.row.id ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                <span className="ml-2">Remove</span>
              </Button>
            </CardHeader>
            <CardContent>
              <DomainConfiguration
                domain={entry.row.domain}
                domainId={entry.row.id}
              />
            </CardContent>
          </Card>
        ),
      )}
    </div>
  );
}

function aggregateStatus(pair: Pair): string {
  if (pair.apex.status === pair.www.status) return pair.apex.status;
  if (pair.apex.status === 'active' && pair.www.status === 'active') {
    return 'active';
  }
  // Mixed: lean to the "needs attention" side.
  if (pair.apex.status === 'misconfigured' || pair.www.status === 'misconfigured') {
    return 'misconfigured';
  }
  return 'pending';
}

export { verifyDomainById };
