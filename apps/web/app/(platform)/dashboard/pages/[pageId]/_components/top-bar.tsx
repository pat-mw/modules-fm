'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, ExternalLink, Eye } from 'lucide-react';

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
 * Primary-action state machine (post local-first drafts, slice
 * update_08):
 *   - draft                                 → Publish
 *                                              (flushes local draft via
 *                                              saveDraft(), then flips
 *                                              status to published)
 *   - published + clean (draft == synced)    → Published (disabled)
 *   - published + dirty (local differs)      → Update live
 *                                              (calls saveDraft(); status
 *                                              unchanged)
 *
 * The dirty signal is the collection row's `isDirty` flag — same
 * signal the DirtyBanner reads. The banner is the non-status path;
 * this button is the status-aware path. Publish on a draft page
 * flushes-then-promotes in one click.
 */
export function TopBar({
  pickerEntries,
  host,
}: {
  pickerEntries: PagePickerEntry[];
  host: TenantHostInfo;
}) {
  const { state, setPageStatus, saveDraft } = useBuilder();
  const [isPending, startTransition] = useTransition();

  const isPublished = state.page.status === 'published';
  const isDirty = state.isDirty;
  const isSaving = state.saveStatus.phase === 'saving';

  type ActionVariant = 'publish' | 'update' | 'published-clean';
  const variant: ActionVariant = !isPublished
    ? 'publish'
    : isDirty
      ? 'update'
      : 'published-clean';

  const onPrimary = () => {
    startTransition(async () => {
      if (variant === 'publish') {
        // Flush local-first draft before promoting, so "Publish" on
        // a dirty page pushes current canvas state in one click.
        if (isDirty) {
          const result = await saveDraft();
          if (!result.ok) return;
        }
        await publishPage(state.page.id);
        setPageStatus('published');
      } else if (variant === 'update') {
        await saveDraft();
      }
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

      <Link
        href={`/dashboard/pages/${state.page.id}/preview`}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
        title="Preview the local draft (what publishing now would show)"
      >
        <Eye className="size-3.5" />
        Preview
      </Link>
      <a
        href={host.liveUrl}
        target="_blank"
        rel="noreferrer"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
        title="Open the public URL (what the published page serves)"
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
