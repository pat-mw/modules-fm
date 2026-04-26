'use server';

import { signOut } from '@modules-fm/auth/server';

export async function signOutAction() {
  await signOut('/');
}
