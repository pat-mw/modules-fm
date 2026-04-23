'use server';

import { redirect } from 'next/navigation';

import { clientEnv } from '@modules-fm/env/client';

import { createServerSupabaseClient } from './client';

export type ActionResult = { ok: true } | { ok: false; error: string };

export type SignUpResult =
  | { ok: true; hasSession: boolean }
  | { ok: false; error: string };

/**
 * Sign in with email + password. On success the Supabase SDK writes the
 * auth cookies into the response; the caller is expected to `redirect`
 * the user after handling the result.
 */
export async function signInWithPassword(input: {
  email: string;
  password: string;
}): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/**
 * Sign up with email + password.
 *
 * Supabase returns a session immediately when email confirmation is
 * disabled (local dev). When confirmation is on (prod), `data.session`
 * is null and the user must click the email link. We surface
 * `hasSession` so the caller can either redirect to step 2 (`/welcome`)
 * right away or show a "check your inbox" state. The confirmation
 * email's callback points at `/auth/callback?next=/welcome` so the
 * deferred path lands on step 2 too.
 */
export async function signUpWithPassword(input: {
  email: string;
  password: string;
}): Promise<SignUpResult> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      emailRedirectTo: `${clientEnv.NEXT_PUBLIC_APP_URL}/auth/callback?next=/welcome`,
    },
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, hasSession: data.session !== null };
}

/**
 * Send a password-reset email. Returns `{ ok: true }` even if the address
 * is unknown (Supabase does not disclose account existence), which matches
 * what the UI wants to show the user ("if that address is registered…").
 */
export async function requestPasswordReset(input: {
  email: string;
}): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.resetPasswordForEmail(input.email, {
    redirectTo: `${clientEnv.NEXT_PUBLIC_APP_URL}/auth/reset-password/confirm`,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/**
 * Set a new password for the currently signed-in user. Consumed by the
 * `/reset-password/confirm` form — the flow is: user clicks the email
 * link → `GET /auth/reset-password/confirm?code=…` exchanges the token
 * for a temporary session → user lands on `/reset-password/confirm`
 * with that session → submits this action to finalise the new password.
 *
 * Requires an active session; Supabase rejects the call otherwise. The
 * caller should treat that case as "the reset link expired, start over".
 */
export async function updatePassword(input: {
  password: string;
}): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.updateUser({ password: input.password });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/**
 * Sign the user out and redirect to `/`. Invalidates the session on the
 * Supabase side and clears cookies.
 */
export async function signOut(redirectTo = '/'): Promise<never> {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut();
  redirect(redirectTo);
}
