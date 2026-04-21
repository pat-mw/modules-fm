/**
 * Server component that exercises `@modules-fm/orpc/client/server` —
 * the in-process RSC caller. No HTTP round-trip; the procedure runs
 * in the same process as the RSC.
 *
 * If this renders with a timestamp, the server-side path works:
 * procedures are callable, the context builder is returning a usable
 * ctx, and the public-procedure ladder compiles end-to-end.
 */

import { headers } from 'next/headers';
import { createServerCaller } from '@modules-fm/orpc/client/server';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@modules-fm/ui/components/card';

export async function ServerCallerProbe() {
  const caller = await createServerCaller(await headers());
  const now = await caller.health.now();
  const echo = await caller.health.echo({ message: 'hello from RSC' });

  return (
    <Card data-testid="server-caller-probe">
      <CardHeader>
        <CardTitle>Server caller (RSC)</CardTitle>
        <CardDescription>
          In-process oRPC call from a React Server Component via{' '}
          <code>createServerCaller</code> — no HTTP hop.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <div data-testid="server-caller-now">
          <span className="font-medium">health.now:</span>{' '}
          <code>{now.now}</code> · uptime {now.uptimeSeconds}s · node{' '}
          {now.nodeVersion}
        </div>
        <div data-testid="server-caller-echo">
          <span className="font-medium">health.echo:</span>{' '}
          <code>{echo.message}</code> @ <code>{echo.receivedAt}</code>
        </div>
      </CardContent>
    </Card>
  );
}
