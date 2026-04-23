'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, ExternalLink } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';
import { cn } from '@modules-fm/ui/lib/utils';

import { publishPage } from '../_actions';
import { useBuilder } from './builder-context';
import { PagePicker } from './page-picker';
import { PageSettingsDialog } from './page-settings-dialog';
import { SaveStatusIndicator } from './save-status-indicator';
import type { PagePickerEntry, TenantHostInfo } from './builder-types';

/**
 * Top bar per mockup 2. Four regions:
 *   [back] [page picker] | [save status] | [open live] [primary action] [gear]
 *
 * The primary action implements the four-state machine described in
 * plan §3 — its label survives the draft/publish follow-up:
 *   - draft                                → Publish
 *   - published + has unsaved-to-live edits → Update live
 *   - published + clean                    → Published (disabled)
 * The "has unsaved-to-live edits" signal is derived from the save
 * status in this MVP (every saved edit is already live). When the
 * follow-up ships draft semantics, this same computation swaps to
 * "draft differs from published" without touching the button.
 */
export function TopBar({
  pickerEntries,
  host,
}: {
  pickerEntries: PagePickerEntry[];
  host: TenantHostInfo;
}) {
  const { state, setPageStatus } = useBuilder();
  const [isPending, startTransition] = useTransition();

  const isPublished = state.page.status === 'published';
  const hasPendingSave = state.saveStatus.phase === 'saving';
  // MVP: every persisted change is immediately live. The mockup's
  // "Update live" state only lights up when a save is mid-flight
  // (transient). After draft/publish lands, this becomes
  // `state.blocks !== publishedBlocks`.
  const hasEditsToPromote = isPublished && hasPendingSave;

  type ActionVariant = 'publish' | 'update' | 'published-clean';
  const variant: ActionVariant = !isPublished
    ? 'publish'
    : hasEditsToPromote
      ? 'update'
      : 'published-clean';

  const onPrimary = () => {
    startTransition(async () => {
      await publishPage(state.page.id);
      setPageStatus('published');
    });
  };

  return (
    <header className="border-border bg-card flex h-14 shrink-0 items-center gap-3 border-b px-4">
      <Link
        href="/dashboard/pages"
        className="text-muted-foreground hover:text-foreground inline-flex size-8 items-center justify-center rounded-md"
        title="Back to pages"
      >
        <ArrowLeft className="size-4" />
      </Link>

      <PagePicker current={state.page} entries={pickerEntries} />

      <div className="flex flex-1 items-center justify-center">
        <SaveStatusIndicator status={state.saveStatus} />
      </div>

      <a
        href={host.liveUrl}
        target="_blank"
        rel="noreferrer"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ExternalLink className="size-3.5" />
        Open live
      </a>

      {variant === 'publish' ? (
        <Button onClick={onPrimary} disabled={isPending} size="sm">
          {isPending ? 'Publishing…' : 'Publish'}
        </Button>
      ) : variant === 'update' ? (
        <Button onClick={onPrimary} disabled={isPending} size="sm">
          {isPending ? 'Updating…' : 'Update live'}
        </Button>
      ) : (
        <Button
          disabled
          size="sm"
          variant="outline"
          className={cn('cursor-default')}
        >
          <Check className="text-primary size-3.5" />
          Published
        </Button>
      )}

      <PageSettingsDialog />
    </header>
  );
}
