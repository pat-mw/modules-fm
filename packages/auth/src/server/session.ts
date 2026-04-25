import type { Session, User } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';

import { createServerSupabaseClient } from './client';

/**
 * Read the current Supabase session in an RSC or Route Handler.
 * Returns `null` when there is no signed-in user.
 *
 * Prefer {@link getUser} when you need to trust the identity — `getSession`
 * returns cookie-derived state without hitting the auth server, so it's
 * appropriate for gating UI but not for authorization decisions that cross
 * trust boundaries. Use {@link requireUser} for the latter.
 */
export async function getSession(): Promise<Session | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session;
}

/**
 * Verified user — calls Supabase Auth to re-validate the JWT. Use this
 * anywhere an authorization decision is about to be made (loading tenant
 * data, hitting a mutation). Returns `null` if unauthenticated.
 */
export async function getUser(): Promise<User | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/**
 * Like {@link getSession} but redirects to `/login?redirectTo=<path>` when
 * no session is present. Intended for use in page / layout RSCs that must
 * be authenticated.
 */
export async function requireSession(redirectTo = '/login'): Promise<Session> {
  const session = await getSession();
  if (!session) redirect(redirectTo);
  return session;
}

/**
 * Verified variant of {@link requireSession}. Prefer this when the caller
 * will use the identity for an authorization check.
 */
export async function requireUser(redirectTo = '/login'): Promise<User> {
  const user = await getUser();
  if (!user) redirect(redirectTo);
  return user;
}

/**
 * Inverse of {@link requireSession} — redirects authenticated callers AWAY
 * from a page (default: `/dashboard`). Intended for the marketing landing
 * page and the auth surfaces (`/login`, `/signup`, `/reset-password`)
 * where a signed-in visitor has nothing to do. Uses cookie-derived
 * `getSession` so the check is fast (no Auth round-trip); the destination
 * page can re-verify with `requireUser` if it needs the trusted identity.
 */
export async function redirectIfAuthed(destination = '/dashboard'): Promise<void> {
  const session = await getSession();
  if (session) redirect(destination);
}
