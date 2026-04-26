'use client';

import { BuilderProvider } from './builder-context';
import { Canvas } from './canvas';
import { ConflictPrompt } from './conflict-prompt';
import { DirtyBanner } from './dirty-banner';
import { Inspector } from './inspector';
import { Palette } from './palette';
import { TopBar } from './top-bar';
import type { BuilderProps } from './builder-types';

/**
 * Root client component for the page builder. Hydrates the context
 * from server-loaded props and lays out the three-pane body below
 * the top bar.
 *
 * The builder is self-contained — no dashboard shell, no sidebar.
 * See `[pageId]/layout.tsx` for the full-viewport container.
 */
export function Builder({
  page,
  initialBlocks,
  palette,
  pickerEntries,
  host,
  tenant,
  themePreview,
}: BuilderProps) {
  return (
    <BuilderProvider initialPage={page} initialBlocks={initialBlocks}>
      <TopBar pickerEntries={pickerEntries} host={host} />
      <div className="flex flex-1 overflow-hidden">
        <Palette palette={palette} />
        <Canvas host={host} tenant={tenant} themePreview={themePreview} />
        <Inspector />
      </div>
      <DirtyBanner />
      <ConflictPrompt />
    </BuilderProvider>
  );
}
