'use client';

/**
 * Client component that exercises `@modules-fm/orpc/client/react` —
 * the React-Query flavoured client. Goes over HTTP to
 * `/api/orpc/health/*` (the route handler at
 * `app/api/orpc/[[...orpc]]/route.ts`).
 *
 * Exercises both shapes the app actually cares about:
 *   - A `useQuery` for a no-input procedure (`health.ping`).
 *   - A `useMutation` for an input-taking procedure (`health.echo`).
 */

import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { Button } from '@modules-fm/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@modules-fm/ui/components/card';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';

import { utils } from '../api';

export function ReactClientProbe() {
  const ping = useQuery(utils.health.ping.queryOptions());

  const [echoInput, setEchoInput] = useState('hello from client');
  const echo = useMutation(utils.health.echo.mutationOptions());

  return (
    <Card data-testid="react-client-probe">
      <CardHeader>
        <CardTitle>React client (TanStack Query)</CardTitle>
        <CardDescription>
          HTTP oRPC calls from a <code>'use client'</code> component via{' '}
          <code>createORPCReactClient</code> + <code>@orpc/tanstack-query</code>.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div
          data-testid="react-client-ping"
          className="flex items-center gap-2"
        >
          <span className="font-medium">health.ping (useQuery):</span>
          {ping.isPending && <span>loading…</span>}
          {ping.isError && (
            <span className="text-destructive">
              error: {String(ping.error)}
            </span>
          )}
          {ping.data && (
            <code>{JSON.stringify(ping.data)}</code>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => ping.refetch()}
            disabled={ping.isFetching}
          >
            Refetch
          </Button>
        </div>

        <div className="space-y-2">
          <Label htmlFor="echo-input" className="font-medium">
            health.echo (useMutation)
          </Label>
          <div className="flex gap-2">
            <Input
              id="echo-input"
              value={echoInput}
              onChange={(e) => setEchoInput(e.target.value)}
              placeholder="Message to echo"
            />
            <Button
              onClick={() => echo.mutate({ message: echoInput })}
              disabled={echo.isPending || !echoInput}
            >
              Send
            </Button>
          </div>
          {echo.isError && (
            <p className="text-destructive" data-testid="react-client-echo-error">
              error: {String(echo.error)}
            </p>
          )}
          {echo.data && (
            <p data-testid="react-client-echo-result">
              echoed: <code>{echo.data.message}</code> @{' '}
              <code>{echo.data.receivedAt}</code>
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
