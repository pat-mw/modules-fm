'use client';

/**
 * `<CustomDomain />` — add-domain form + polled status/config view.
 *
 * Adapted from Vercel Platforms registry (@vercel/platforms custom-domain).
 * Differences from the upstream:
 *   - imports rewritten for our workspace layout
 *     (`@/components/ui/*` → `@modules-fm/ui/components/*`).
 *   - server actions imported from the sibling `../_actions.ts`.
 *   - `dnsRecordsToSet` treated as an array end-to-end (our
 *     `BlockStatusResponse` shape); upstream's registry code used
 *     `records={[data.dnsRecordsToSet]}` which assumes a single record.
 *     Our stub + real clients can both return multiple records, so we
 *     pass the array through.
 *   - additional "Verify now" button that calls `verifyDomainById`
 *     to fast-path the dev-stub flow; production uses the cron-driven
 *     reconciler. Scoped behind `row` prop — the caller supplies the
 *     row so we know the `domainId`.
 */

import {
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  XCircle,
} from 'lucide-react';
import { type HTMLAttributes, useState } from 'react';
import useSWR, { preload } from 'swr';

import { Button } from '@modules-fm/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@modules-fm/ui/components/card';
import { Input } from '@modules-fm/ui/components/input';
import { cn } from '@modules-fm/ui/lib/utils';

import {
  addDomain,
  getDomainStatus,
  verifyDomainById,
} from '../_actions';
import { DNSTable } from './dns-table';
import { PairedDomainConfiguration } from './paired-domain-configuration';

export type InlineSnippetProps = HTMLAttributes<HTMLSpanElement>;

export const InlineSnippet = ({ className, ...props }: InlineSnippetProps) => (
  <span
    className={cn(
      'bg-muted rounded-md px-1 py-0.5 font-mono text-sm',
      className,
    )}
    {...props}
  />
);

export const useDomainStatus = (domain: string) =>
  useSWR(`domain-status-${domain}`, () => getDomainStatus(domain), {
    refreshInterval: 20_000,
  });

export const preloadDomainStatus = (domain: string) =>
  preload(`domain-status-${domain}`, () => getDomainStatus(domain));

export type DomainConfigurationProps = HTMLAttributes<HTMLDivElement> & {
  domain: string;
  /** Optional row id; when provided, shows a dev "Verify now" button. */
  domainId?: string;
};

export const DomainConfiguration = ({
  domain,
  domainId,
  className,
  ...props
}: DomainConfigurationProps) => {
  const { data, isLoading, mutate, isValidating } = useDomainStatus(domain);
  const [verifying, setVerifying] = useState(false);

  if (isLoading || !data) return <DomainConfigurationSkeleton className={className} {...props} />;

  if (data.status === 'Valid Configuration') {
    return (
      <div
        className={cn(
          'text-muted-foreground flex w-full justify-start gap-2',
          className,
        )}
        {...props}
      >
        <DomainStatusIcon domain={domain} />
        <p>Domain is configured correctly.</p>
      </div>
    );
  }

  if (data.status === 'Domain is not added') {
    return (
      <div className="text-muted-foreground w-full text-left text-sm">
        Save the domain to add it to your site.
      </div>
    );
  }

  return (
    <div className={cn('w-full space-y-4', className)} {...props}>
      {data.status === 'Pending Verification' ? (
        <div className="text-muted-foreground w-full text-left text-sm">
          Set the following DNS records with your registrar to verify ownership
          of <InlineSnippet>{domain}</InlineSnippet>:
        </div>
      ) : (
        <div className="text-destructive w-full text-left text-sm">
          Vercel reports an invalid configuration. Set the records below and
          click Refresh.
        </div>
      )}

      <DNSTable records={data.dnsRecordsToSet} />

      <div className="flex w-full justify-end gap-2">
        {domainId ? (
          <Button
            disabled={verifying}
            onClick={async () => {
              setVerifying(true);
              try {
                await verifyDomainById(domainId);
                await mutate();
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
          onClick={() => mutate()}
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
};

/**
 * Loading placeholder rendered while the first `getDomainStatus` poll
 * is in flight. Gives artists a clear "we're fetching" signal instead
 * of an empty stretch of card footer that later pops in with data.
 * Shared by the paired-variant via re-export below.
 */
export const DomainConfigurationSkeleton = ({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('w-full space-y-3', className)} {...props}>
    <div className="flex items-center gap-2 text-muted-foreground text-sm">
      <LoaderCircle className="h-4 w-4 animate-spin" />
      <span>Loading DNS configuration…</span>
    </div>
    <div className="space-y-2">
      <div className="bg-muted h-8 animate-pulse rounded" />
      <div className="bg-muted h-8 animate-pulse rounded" />
    </div>
  </div>
);

export type DomainStatusIconProps = { domain: string };

export const DomainStatusIcon = ({ domain }: DomainStatusIconProps) => {
  const { data, isLoading } = useDomainStatus(domain);

  if (isLoading) {
    return <LoaderCircle className="animate-spin text-black dark:text-white" />;
  }

  if (data?.status === 'Valid Configuration') {
    return (
      <CheckCircle2
        className="text-white dark:text-white"
        fill="#2563EB"
        stroke="currentColor"
      />
    );
  }

  if (data?.status === 'Pending Verification') {
    return (
      <AlertCircle
        className="text-white dark:text-black"
        fill="#FBBF24"
        stroke="currentColor"
      />
    );
  }

  if (
    data?.status === 'Domain is not added' ||
    data?.status === 'Invalid Configuration'
  ) {
    return (
      <XCircle
        className="text-white dark:text-black"
        fill="#DC2626"
        stroke="currentColor"
      />
    );
  }

  return null;
};

export type CustomDomainProps = {
  defaultDomain?: string;
  /** When provided, shows the Verify-now button inside the config block. */
  defaultDomainId?: string;
};

export const CustomDomain = ({
  defaultDomain,
  defaultDomainId,
}: CustomDomainProps) => {
  const [domain, setDomain] = useState<string | null>(defaultDomain ?? null);
  const [domainId, setDomainId] = useState<string | undefined>(defaultDomainId);
  const [pairedWww, setPairedWww] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [siblingWarning, setSiblingWarning] = useState<string | null>(null);

  return (
    <form
      className="@container w-full max-w-[620px]"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        setSiblingWarning(null);
        setPairedWww(null);
        setSubmitting(true);
        try {
          const data = new FormData(event.currentTarget);
          const customDomain = (data.get('customDomain') as string)
            .trim()
            .toLowerCase();
          if (!customDomain) {
            setError('Enter a domain name.');
            return;
          }
          const result = await addDomain(customDomain);
          if (!result.ok) {
            setError(result.error);
            return;
          }
          if (result.sibling && !result.sibling.ok) {
            setSiblingWarning(
              `Added ${customDomain}, but auto-registering www.${customDomain} failed: ${result.sibling.error}. You can add it manually.`,
            );
          }
          // When the sibling add succeeded, preload both hosts and
          // render the paired view inline so the artist immediately
          // sees BOTH DNS records, matching the list-view behaviour.
          const sibling = result.sibling;
          if (sibling && sibling.ok === true) {
            const www = `www.${customDomain}`;
            await Promise.all([
              preloadDomainStatus(customDomain),
              preloadDomainStatus(www),
            ]);
            setPairedWww(www);
          } else {
            await preloadDomainStatus(customDomain);
            setPairedWww(null);
          }
          setDomain(customDomain);
          // `addDomain` doesn't currently return the row id; poll once to
          // let the row land, then clear domainId (Verify-now button gates
          // on a pre-known id). Multi-domain listing surface pairs id with
          // domain for us explicitly.
          setDomainId(undefined);
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
        } finally {
          setSubmitting(false);
        }
      }}
    >
      <Card className="flex flex-col">
        <CardHeader className="flex flex-col text-left">
          <CardTitle>Custom Domain</CardTitle>
          <CardDescription>The custom domain for your site.</CardDescription>
        </CardHeader>
        <CardContent className="@sm:flex-row @sm:justify-between relative flex w-full flex-col items-center justify-start gap-2">
          <Input
            defaultValue={defaultDomain}
            maxLength={253}
            name="customDomain"
            onChange={(e) => {
              e.target.value = e.target.value.toLowerCase();
            }}
            placeholder="artist.example.com"
            type="text"
          />
          <Button className="@sm:w-20 w-full" type="submit" variant="outline">
            {submitting ? <LoaderCircle className="animate-spin" /> : 'Save'}
          </Button>
        </CardContent>
        {error ? (
          <CardFooter className="border-destructive/30 text-destructive border-t pt-4 text-sm">
            {error}
          </CardFooter>
        ) : null}
        {siblingWarning ? (
          <CardFooter className="border-t pt-4 text-sm text-amber-700 dark:text-amber-400">
            {siblingWarning}
          </CardFooter>
        ) : null}
        {domain && !error && (
          <CardFooter className="border-muted flex flex-col gap-4 border-t-2 pt-4 text-sm">
            {pairedWww ? (
              <PairedDomainConfiguration apex={domain} www={pairedWww} />
            ) : (
              <DomainConfiguration domain={domain} domainId={domainId} />
            )}
          </CardFooter>
        )}
      </Card>
    </form>
  );
};
