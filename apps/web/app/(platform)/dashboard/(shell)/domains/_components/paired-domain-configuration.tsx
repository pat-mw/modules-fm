'use client';

/**
 * `<PairedDomainConfiguration />` — the apex + `www.<apex>` variant of
 * `<DomainConfiguration />`. Renders a single `<DNSTable />` merging
 * both domains' `dnsRecordsToSet`, plus an aggregated status line.
 *
 * Uses `useDomainStatus` twice (one SWR poll per underlying domain).
 * Pairing is visual only — there's no `getStatusPair` oRPC procedure
 * because two 20s polls is not a load problem worth a new endpoint.
 *
 * Status aggregation:
 *   - Both `Valid Configuration` → `Valid Configuration`
 *   - Any `Invalid Configuration` → `Invalid Configuration`
 *   - Else → `Pending Verification`
 */

import { LoaderCircle } from 'lucide-react';
import { type HTMLAttributes, useState } from 'react';

import { Button } from '@modules-fm/ui/components/button';
import { cn } from '@modules-fm/ui/lib/utils';

import { verifyDomainById } from '../_actions';
import {
  DomainConfigurationSkeleton,
  DomainStatusIcon,
  InlineSnippet,
  useDomainStatus,
} from './custom-domain';
import { DNSTable } from './dns-table';

export type PairedDomainConfigurationProps = HTMLAttributes<HTMLDivElement> & {
  apex: string;
  www: string;
  /** Row ids — passing both enables the Verify-now dev action for both. */
  apexId?: string;
  wwwId?: string;
};

export function PairedDomainConfiguration({
  apex,
  www,
  apexId,
  wwwId,
  className,
  ...props
}: PairedDomainConfigurationProps) {
  const apexStatus = useDomainStatus(apex);
  const wwwStatus = useDomainStatus(www);
  const [verifying, setVerifying] = useState(false);

  if (
    apexStatus.isLoading ||
    wwwStatus.isLoading ||
    !apexStatus.data ||
    !wwwStatus.data
  ) {
    return <DomainConfigurationSkeleton className={className} {...props} />;
  }

  const aggregated = aggregate(apexStatus.data.status, wwwStatus.data.status);

  if (aggregated === 'Valid Configuration') {
    return (
      <div
        className={cn(
          'text-muted-foreground flex w-full justify-start gap-2',
          className,
        )}
        {...props}
      >
        <DomainStatusIcon domain={apex} />
        <p>Both domains are configured correctly.</p>
      </div>
    );
  }

  const records = [
    ...apexStatus.data.dnsRecordsToSet,
    ...wwwStatus.data.dnsRecordsToSet,
  ];
  const isValidating = apexStatus.isValidating || wwwStatus.isValidating;

  return (
    <div className={cn('w-full space-y-4', className)} {...props}>
      {aggregated === 'Pending Verification' ? (
        <div className="text-muted-foreground w-full text-left text-sm">
          Set the following DNS records with your registrar for{' '}
          <InlineSnippet>{apex}</InlineSnippet> and{' '}
          <InlineSnippet>{www}</InlineSnippet>:
        </div>
      ) : (
        <div className="text-destructive w-full text-left text-sm">
          Vercel reports an invalid configuration for at least one of these
          domains. Set the records below and click Refresh.
        </div>
      )}

      <DNSTable records={records} />

      <div className="flex w-full justify-end gap-2">
        {apexId && wwwId ? (
          <Button
            disabled={verifying}
            onClick={async () => {
              setVerifying(true);
              try {
                await Promise.all([
                  verifyDomainById(apexId),
                  verifyDomainById(wwwId),
                ]);
                await Promise.all([apexStatus.mutate(), wwwStatus.mutate()]);
              } finally {
                setVerifying(false);
              }
            }}
            size="sm"
          >
            {verifying ? (
              <>
                <LoaderCircle className="animate-spin" /> Verifying
              </>
            ) : (
              'Verify now'
            )}
          </Button>
        ) : null}
        <Button
          disabled={isValidating}
          onClick={() => {
            apexStatus.mutate();
            wwwStatus.mutate();
          }}
          size="sm"
          variant="outline"
        >
          {isValidating ? (
            <>
              <LoaderCircle className="animate-spin" /> Refresh
            </>
          ) : (
            'Refresh'
          )}
        </Button>
      </div>
    </div>
  );
}

type Status =
  | 'Valid Configuration'
  | 'Pending Verification'
  | 'Invalid Configuration'
  | 'Domain is not added';

function aggregate(a: Status, b: Status): Status {
  if (a === 'Valid Configuration' && b === 'Valid Configuration') {
    return 'Valid Configuration';
  }
  if (a === 'Invalid Configuration' || b === 'Invalid Configuration') {
    return 'Invalid Configuration';
  }
  // If either side is 'Domain is not added' we still show Pending, since
  // the user just saved the apex and the rows both exist in the DB —
  // 'Domain is not added' here would indicate a fresh-poll race.
  return 'Pending Verification';
}
