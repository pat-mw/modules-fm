'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { RouterClient } from '@orpc/server';
import { toast } from 'sonner';

import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';
import { Button } from '@modules-fm/ui/components/button';
import { Label } from '@modules-fm/ui/components/label';
import {
  NativeSelect,
  NativeSelectOption,
} from '@modules-fm/ui/components/native-select';
import { Switch } from '@modules-fm/ui/components/switch';
import { Textarea } from '@modules-fm/ui/components/textarea';

import type { showsRouter } from '../server/orpc';
import {
  defaultSettings,
  settingsSchema,
  type ShowsSettings,
} from '../settings';

/**
 * Per-tenant settings panel for the Shows module.
 *
 * Hydrates from the `initialSettings` prop (passed by the dashboard
 * module-detail page after reading `tenant_modules.settings`).
 * Falls back to `defaultSettings` if the prop is missing or fails
 * Zod validation — keeps the form stable on first render.
 *
 * Save calls `modules.shows.updateSettings`. The router validates the
 * payload (same `settingsSchema` we parse against here), writes to
 * the JSONB column, and busts the host-level cache so public renders
 * pick up the new timezone / showPastShows.
 */

const TIMEZONE_OPTIONS = [
  { value: 'UTC', label: 'UTC' },
  { value: 'Europe/London', label: 'Europe/London (UK)' },
  { value: 'Europe/Berlin', label: 'Europe/Berlin (CET)' },
  { value: 'America/New_York', label: 'America/New_York (ET)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PT)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (JST)' },
  { value: 'Australia/Sydney', label: 'Australia/Sydney (AEST/AEDT)' },
] as const;

type ShowsClient = RouterClient<{
  modules: {
    shows: { updateSettings: typeof showsRouter.updateSettings };
  };
}>;

export function ShowsSettingsPanel({
  initialSettings,
}: {
  initialSettings?: unknown;
}) {
  const orpcClient = useModuleOrpc() as ShowsClient | null;

  const parsed = settingsSchema.safeParse(initialSettings ?? {});
  const initial: ShowsSettings = parsed.success
    ? parsed.data
    : defaultSettings;

  const [timezone, setTimezone] = useState(initial.timezone);
  const [showPastShows, setShowPastShows] = useState(initial.showPastShows);
  const [defaultDescription, setDefaultDescription] = useState(
    initial.defaultDescription ?? '',
  );

  const save = useMutation({
    mutationFn: async (values: ShowsSettings) => {
      if (!orpcClient) throw new Error('orpc client not available');
      return orpcClient.modules.shows.updateSettings({ settings: values });
    },
    onSuccess: () => {
      toast.success('Settings saved');
    },
    onError: (err) => {
      toast.error(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
    },
  });

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({
          timezone,
          showPastShows,
          defaultDescription: defaultDescription.trim() || undefined,
        });
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="shows-timezone">Timezone</Label>
        <NativeSelect
          id="shows-timezone"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
        >
          {TIMEZONE_OPTIONS.map((tz) => (
            <NativeSelectOption key={tz.value} value={tz.value}>
              {tz.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <p className="text-muted-foreground text-xs">
          Show dates display in this timezone on the public site.
        </p>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-md border p-4">
        <div className="flex flex-col gap-1">
          <Label htmlFor="shows-past">Include past shows on /shows</Label>
          <p className="text-muted-foreground text-xs">
            Off by default. Past shows always remain visible at their direct URLs.
          </p>
        </div>
        <Switch
          id="shows-past"
          checked={showPastShows}
          onCheckedChange={setShowPastShows}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="shows-default-description">Default description (markdown)</Label>
        <Textarea
          id="shows-default-description"
          value={defaultDescription}
          onChange={(e) => setDefaultDescription(e.target.value)}
          rows={4}
          maxLength={2000}
          placeholder="Pre-fill new shows with this text…"
        />
        <p className="text-muted-foreground text-xs">
          Optional. Pre-populates the description field when creating a new show.
        </p>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save settings'}
        </Button>
      </div>
    </form>
  );
}
