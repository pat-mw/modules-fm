'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@modules-fm/ui/components/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@modules-fm/ui/components/form';
import { Input } from '@modules-fm/ui/components/input';

import { updatePassword } from '../server/actions';

const SetNewPasswordSchema = z
  .object({
    password: z.string().min(8, 'At least 8 characters'),
    confirm: z.string().min(8, 'At least 8 characters'),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: 'Passwords must match',
  });

type SetNewPasswordValues = z.infer<typeof SetNewPasswordSchema>;

/**
 * Final step of the password-reset flow. Rendered inside
 * `/reset-password/confirm`. The user arrives with a fresh session
 * (granted by `/auth/reset-password/confirm/route.ts` after exchanging
 * the email's `?code=`); submitting this form calls
 * `supabase.auth.updateUser({ password })` via a server action.
 *
 * On success: navigate to `/dashboard?passwordReset=1` so the caller
 * lands somewhere useful and existing dashboard code can optionally
 * surface a "password updated" notice from the query param. The
 * `router.refresh()` flushes the RSC cache so the dashboard reads the
 * post-reset session.
 */
export function SetNewPasswordForm() {
  const router = useRouter();
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const form = useForm<SetNewPasswordValues>({
    resolver: zodResolver(SetNewPasswordSchema),
    defaultValues: { password: '', confirm: '' },
  });

  function onSubmit(values: SetNewPasswordValues) {
    setFormError(null);
    startTransition(async () => {
      const result = await updatePassword({ password: values.password });
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      router.push('/dashboard?passwordReset=1');
      router.refresh();
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>New password</FormLabel>
              <FormControl>
                <Input type="password" autoComplete="new-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="confirm"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Confirm new password</FormLabel>
              <FormControl>
                <Input type="password" autoComplete="new-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        {formError ? (
          <p className="text-destructive text-sm" role="alert">
            {formError}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'Saving…' : 'Save new password'}
        </Button>
      </form>
    </Form>
  );
}
