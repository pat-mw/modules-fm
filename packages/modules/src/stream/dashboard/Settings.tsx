'use client';

import { useState } from 'react';
import type { RouterClient } from '@orpc/server';
import { useMutation } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';
import { Button } from '@modules-fm/ui/components/button';
import { Checkbox } from '@modules-fm/ui/components/checkbox';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';
import {
  RadioGroup,
  RadioGroupItem,
} from '@modules-fm/ui/components/radio-group';

import type { streamRouter } from '../server/orpc';
import { defaultSettings, type StreamSettings } from '../settings';

/**
 * Per-tenant settings for the `stream` module.
 *
 * Wired to `streamRouter.updateSettings` which writes
 * `tenant_modules.settings` JSONB and busts the tenant + per-module
 * cache tags so visitor renders re-pick on the next request.
 *
 * Visibility model is `'public' | 'private'` per slice F+I —
 * "unlisted" is subsumed by share links.
 */

type SettingsClient = RouterClient<{
  modules: {
    stream: {
      updateSettings: typeof streamRouter.updateSettings;
    };
  };
}>;

export function StreamSettingsPanel({
  initialSettings,
}: {
  initialSettings?: unknown;
}) {
  const orpc = useModuleOrpc() as unknown as SettingsClient | null;

  const seed: StreamSettings = (() => {
    const s = (initialSettings ?? {}) as Partial<StreamSettings>;
    // Migrate stale enum values from before the slice F+I two-state
    // collapse. `'draft'` and `'unlisted'` both map to `'private'`
    // because the safety posture matches.
    const v = s.defaultVisibility as string | undefined;
    const defaultVisibility: StreamSettings['defaultVisibility'] =
      v === 'public' || v === 'private'
        ? v
        : defaultSettings.defaultVisibility;
    return {
      defaultVisibility,
      allowDownloads: s.allowDownloads ?? defaultSettings.allowDownloads,
      footerCredit: s.footerCredit,
      accentTint: s.accentTint ?? defaultSettings.accentTint,
    };
  })();

  const [draft, setDraft] = useState<StreamSettings>(seed);

  const save = useMutation({
    mutationFn: (settings: StreamSettings) => {
      if (!orpc) throw new Error('orpc client not ready');
      return orpc.modules.stream.updateSettings({ settings });
    },
    onSuccess: () => {
      toast.success('Settings saved');
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : String(err);
      toast.error(`Save failed: ${message}`, { duration: 10_000 });
    },
  });

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(draft);
      }}
    >
      <div className="flex flex-col gap-2">
        <Label>Default visibility on upload</Label>
        <RadioGroup
          value={draft.defaultVisibility}
          onValueChange={(v) =>
            setDraft({
              ...draft,
              defaultVisibility: v as StreamSettings['defaultVisibility'],
            })
          }
          className="gap-2"
        >
          <label className="border-border flex cursor-pointer items-start gap-2 rounded-md border p-3">
            <RadioGroupItem
              value="public"
              id="stream-vis-public"
              className="mt-0.5"
            />
            <div className="flex flex-col">
              <span className="text-sm font-medium">Public</span>
              <span className="text-muted-foreground text-xs">
                New uploads appear in the catalog and stream openly.
              </span>
            </div>
          </label>
          <label className="border-border flex cursor-pointer items-start gap-2 rounded-md border p-3">
            <RadioGroupItem
              value="private"
              id="stream-vis-private"
              className="mt-0.5"
            />
            <div className="flex flex-col">
              <span className="text-sm font-medium">Private</span>
              <span className="text-muted-foreground text-xs">
                New uploads are hidden from the catalog. Share via per-track
                or per-album share links. Recommended default.
              </span>
            </div>
          </label>
        </RadioGroup>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={draft.allowDownloads}
          onCheckedChange={(v) =>
            setDraft({ ...draft, allowDownloads: v === true })
          }
        />
        Allow visitors to download original audio files
      </label>

      <label className="flex items-start gap-2 text-sm">
        <Checkbox
          className="mt-0.5"
          checked={draft.accentTint}
          onCheckedChange={(v) =>
            setDraft({ ...draft, accentTint: v === true })
          }
        />
        <span className="flex flex-col gap-0.5">
          <span>Accent-tint the music section</span>
          <span className="text-muted-foreground text-xs">
            Adds a per-album gradient + radial glow behind /music. Off by
            default — the section uses the plain tenant background.
          </span>
        </span>
      </label>

      <div className="flex flex-col gap-1">
        <Label htmlFor="stream-footer">Footer credit (optional)</Label>
        <Input
          id="stream-footer"
          value={draft.footerCredit ?? ''}
          onChange={(e) =>
            setDraft({
              ...draft,
              footerCredit: e.target.value || undefined,
            })
          }
          placeholder="© 2026 Artist Name. All rights reserved."
        />
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={save.isPending || !orpc}>
          {save.isPending ? (
            <>
              <Loader2 className="mr-1 size-3 animate-spin" /> Saving…
            </>
          ) : (
            'Save'
          )}
        </Button>
      </div>
    </form>
  );
}
