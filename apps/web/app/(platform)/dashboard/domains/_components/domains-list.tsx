'use client';

/**
 * Lightweight list of existing custom domains with remove + verify
 * actions. Complements `<CustomDomain />` (which is a single-domain
 * add-form): once a tenant has >1 custom domain, this list is where
 * each shows up. Uses SWR to auto-refresh after mutations.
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

type Row = {
  id: string;
  domain: string;
  status: string;
  isApex: boolean | null;
  createdAt: string | Date;
};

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

  return (
    <div className="space-y-4">
      {rowState.map((row) => (
        <Card key={row.id}>
          <CardHeader className="flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="font-mono text-base">{row.domain}</CardTitle>
              <p className="text-muted-foreground text-xs uppercase tracking-wide">
                {row.status} · {row.isApex ? 'apex' : 'subdomain'}
              </p>
            </div>
            <Button
              disabled={busy === row.id}
              onClick={async () => {
                setBusy(row.id);
                try {
                  await removeDomainById(row.id);
                  setRowState((prev) => prev.filter((r) => r.id !== row.id));
                } finally {
                  setBusy(null);
                }
              }}
              size="sm"
              variant="outline"
            >
              {busy === row.id ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              <span className="ml-2">Remove</span>
            </Button>
          </CardHeader>
          <CardContent>
            <DomainConfiguration domain={row.domain} domainId={row.id} />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export { verifyDomainById };
