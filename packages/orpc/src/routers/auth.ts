/**
 * `auth` router — session-shaped endpoints.
 *
 * Sign-in / sign-up / password-reset go through `@modules-fm/auth`'s
 * server actions (they need to set cookies, and Next server actions
 * give us that out of the box). This router only exposes the
 * "what session am I carrying?" read.
 */

import { authedProcedure, publicProcedure } from '../procedures.js';

export const authRouter = {
  /** Returns the authenticated user, or `null` for anonymous callers. */
  me: publicProcedure.handler(async ({ context }) => {
    // We reuse the same verification path as `authedProcedure` but don't
    // throw — returning null lets the caller render a logged-out state.
    const { createServerSupabaseClient } = await import('@modules-fm/auth/server');
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    return {
      id: data.user.id,
      email: data.user.email ?? null,
    };
  }),

  /**
   * Whoami-style: returns user + platform-admin flag. Convenience for the
   * dashboard shell so it can decide whether to show the `/admin` link.
   */
  whoami: authedProcedure.handler(async ({ context }) => {
    const { profiles } = await import('@modules-fm/db/schema/core');
    const { eq } = await import('drizzle-orm');
    const [profile] = await context.db
      .select()
      .from(profiles)
      .where(eq(profiles.id, context.user.id))
      .limit(1);

    return {
      user: context.user,
      isPlatformAdmin: profile?.isPlatformAdmin ?? false,
      displayName: profile?.displayName ?? null,
    };
  }),
};
