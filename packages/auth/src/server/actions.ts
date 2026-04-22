'use server';

import { redirect } from 'next/navigation';

import { clientEnv } from '@modules-fm/env/client';

import { createServerSupabaseClient } from './client';

export type ActionResult = { ok: true } | { ok: false; error: string };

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
 * Sign up with email + password. Supabase may require email confirmation
 * depending on project settings; the caller should surface a "check your
 * inbox" state rather than assuming a session is immediately available.
 */
export async function signUpWithPassword(input: {
  email: string;
  password: string;
}): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      emailRedirectTo: `${clientEnv.NEXT_PUBLIC_APP_URL}/auth/callback`,
    },
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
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
