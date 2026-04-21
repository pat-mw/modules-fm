/**
 * `health` router — unauthenticated liveness probes.
 *
 * Used by the smoke test app to exercise both client variants end-to-end,
 * and by ops for uptime checks. Every procedure is `publicProcedure` so
 * it works without any Supabase session — which is exactly what a
 * "can I reach the server?" probe wants.
 *
 * Keep this router dependency-free on purpose: no DB, no auth, no
 * tenant resolution. If any of those throw, the health check still
 * has to return a success so the operator can see the HTTP layer is
 * alive.
 */

import { z } from 'zod';

import { publicProcedure } from '../procedures';

export const healthRouter = {
  /**
   * The simplest possible probe. Returns `{ ok: true }` — no DB hop,
   * no Supabase call. If this 500s, something is deeply wrong with
   * the handler or routing.
   */
  ping: publicProcedure.handler(async () => {
    return { ok: true as const };
  }),

  /**
   * Echo a string. Exercises input validation on the probe path so
   * the smoke test can verify both request-body decoding and Zod
   * enforcement without hitting a mutation.
   */
  echo: publicProcedure
    .input(z.object({ message: z.string().min(1).max(200) }))
    .handler(async ({ input }) => {
      return { message: input.message, receivedAt: new Date().toISOString() };
    }),

  /**
   * Server's current time + Node/runtime version. Useful when
   * debugging "is my client actually hitting the deployed server?"
   * — the timestamp will differ from the client's clock if the
   * request went anywhere near a real network.
   */
  now: publicProcedure.handler(async () => {
    return {
      now: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      nodeVersion: process.version,
    };
  }),
};
