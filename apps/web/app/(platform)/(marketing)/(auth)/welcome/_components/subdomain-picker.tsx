'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { Button } from '@modules-fm/ui/components/button';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';

import { orpc } from '../../../../../orpc';

const DEBOUNCE_MS = 400;

function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

/**
 * Step-2 subdomain claim UI. Drives five visible states from a single
 * debounced `tenants.checkSlugAvailability` query:
 *
 *   - idle       — input below min length; no message, CTA disabled
 *   - checking   — query in flight; "checking…" helper
 *   - available  — green affirmative; CTA enabled
 *   - invalid    — red helper explaining shape rules
 *   - reserved   — red helper ("that subdomain is reserved")
 *   - taken      — red helper ("that subdomain is taken")
 *
 * Submit calls `tenants.create`. If the slug was claimed between the
 * availability check and the mutation (unique-constraint race), the
 * server returns `CONFLICT`; we invalidate the availability query and
 * let the UI flip to "taken" on the next render.
 */
export function SubdomainPicker() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [slug, setSlug] = React.useState('');
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const normalized = slug.toLowerCase().trim();
  const debounced = useDebouncedValue(normalized, DEBOUNCE_MS);
  const canQuery = debounced.length >= 2;

  const availability = useQuery({
    ...orpc.tenants.checkSlugAvailability.queryOptions({
      input: { slug: debounced },
    }),
    enabled: canQuery,
    staleTime: 30_000,
  });

  const createTenant = useMutation({
    ...orpc.tenants.create.mutationOptions(),
    onSuccess: () => {
      router.push('/dashboard');
      router.refresh();
    },
    onError: async (err) => {
      const message = err instanceof Error ? err.message : String(err);
      setSubmitError(message);
      await queryClient.invalidateQueries({
        queryKey: orpc.tenants.checkSlugAvailability.key(),
      });
    },
  });

  const pending = createTenant.isPending;

  // Derive the current display state from the query response + input.
  const status: PickerStatus = (() => {
    if (!canQuery) return { kind: 'idle' };
    if (availability.isPending || availability.isFetching) {
      return { kind: 'checking' };
    }
    if (availability.isError) {
      return { kind: 'error', message: 'Could not check availability' };
    }
    const data = availability.data;
    if (!data) return { kind: 'idle' };
    if (data.available) return { kind: 'available', slug: debounced };
    return { kind: 'unavailable', reason: data.reason };
  })();

  const ctaEnabled = status.kind === 'available' && !pending;

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitError(null);
    if (status.kind !== 'available') return;
    createTenant.mutate({ slug: status.slug });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      <div className="space-y-2">
        <Label htmlFor="subdomain">Your subdomain</Label>
        <div className="border-input focus-within:border-ring focus-within:ring-ring/50 flex items-stretch overflow-hidden rounded-md border bg-transparent shadow-xs transition-[color,box-shadow] focus-within:ring-[3px]">
          <Input
            id="subdomain"
            autoFocus
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="your-name"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="border-0 bg-transparent shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
            disabled={pending}
          />
          <span
            className="text-muted-foreground bg-muted/40 border-input flex items-center border-l px-3 text-sm"
            aria-hidden="true"
          >
            .modules.fm
          </span>
        </div>
        <StatusMessage status={status} />
      </div>

      {submitError ? (
        <p className="text-destructive text-sm" role="alert">
          {submitError}
        </p>
      ) : null}

      <Button type="submit" className="w-full" disabled={!ctaEnabled}>
        {pending ? 'Creating site…' : 'Go to my dashboard →'}
      </Button>
    </form>
  );
}

type PickerStatus =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'available'; slug: string }
  | { kind: 'unavailable'; reason: 'invalid' | 'reserved' | 'taken' }
  | { kind: 'error'; message: string };

function StatusMessage({ status }: { status: PickerStatus }) {
  if (status.kind === 'idle') {
    return (
      <p className="text-muted-foreground text-xs" aria-live="polite">
        Between 2 and 32 characters · lowercase letters, numbers, and
        hyphens.
      </p>
    );
  }
  if (status.kind === 'checking') {
    return (
      <p className="text-muted-foreground text-xs" aria-live="polite">
        Checking availability…
      </p>
    );
  }
  if (status.kind === 'available') {
    return (
      <p className="text-primary text-xs" aria-live="polite">
        <span className="font-mono">{status.slug}.modules.fm</span> is
        available.
      </p>
    );
  }
  if (status.kind === 'error') {
    return (
      <p className="text-destructive text-xs" role="alert">
        {status.message}
      </p>
    );
  }
  const message = (() => {
    switch (status.reason) {
      case 'invalid':
        return 'Use 2–32 lowercase letters, numbers, or hyphens. No leading or trailing hyphen.';
      case 'reserved':
        return 'That subdomain is reserved. Try another.';
      case 'taken':
        return 'That subdomain is taken. Try another.';
    }
  })();
  return (
    <p className="text-destructive text-xs" role="alert">
      {message}
    </p>
  );
}
