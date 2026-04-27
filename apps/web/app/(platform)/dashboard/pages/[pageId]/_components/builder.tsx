'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';

import type { ResolvedTenant } from '@modules-fm/orpc';
import { Button } from '@modules-fm/ui/components/button';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@modules-fm/ui/components/drawer';
import { TooltipProvider } from '@modules-fm/ui/components/tooltip';
import { useIsMobile } from '@modules-fm/ui/hooks/use-mobile';

import { BuilderProvider, useBuilder } from './builder-context';
import { Canvas } from './canvas';
import { ConflictPrompt } from './conflict-prompt';
import { DirtyBanner } from './dirty-banner';
import { Inspector } from './inspector';
import { Palette } from './palette';
import { TopBar } from './top-bar';
import type {
  BuilderProps,
  PaletteEntry,
  TenantHostInfo,
  ThemePreviewAssets,
} from './builder-types';

/**
 * Root client component for the page builder. Hydrates the context
 * from server-loaded props and lays out the body below the top bar.
 *
 * Desktop: three-pane horizontal flex (palette / canvas / inspector).
 * Mobile (<md, <768px): canvas takes the full viewport; palette and
 * inspector live in bottom-anchored Vaul `<Drawer>`s triggered by a
 * FAB (palette) or by tapping a block on the canvas (inspector).
 *
 * Both shells share the same components — `<Palette>` and `<Inspector>`
 * use `w-full md:w-[fixed]` so they fill the Drawer on mobile and keep
 * their fixed widths inside the desktop flex.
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
    // The page builder route lives outside the dashboard `(shell)`
    // group, so it doesn't inherit the sidebar's `TooltipProvider`.
    // Block editors (Links today, future modules) freely render
    // `<Tooltip>` for their affordances — without a provider here
    // every such tooltip throws on mount. React context propagates
    // through portals, so this single wrapper covers both the
    // desktop three-pane and the mobile Vaul drawers.
    <TooltipProvider delayDuration={0}>
      <BuilderProvider initialPage={page} initialBlocks={initialBlocks}>
        <TopBar pickerEntries={pickerEntries} host={host} />
        <BuilderBody
          palette={palette}
          host={host}
          tenant={tenant}
          themePreview={themePreview}
        />
        <DirtyBanner />
        <ConflictPrompt />
      </BuilderProvider>
    </TooltipProvider>
  );
}

function BuilderBody({
  palette,
  host,
  tenant,
  themePreview,
}: {
  palette: PaletteEntry[];
  host: TenantHostInfo;
  tenant: ResolvedTenant;
  themePreview: ThemePreviewAssets;
}) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <BuilderMobile
        palette={palette}
        host={host}
        tenant={tenant}
        themePreview={themePreview}
      />
    );
  }

  return (
    <div className="flex flex-1 overflow-hidden">
      <Palette palette={palette} />
      <Canvas host={host} tenant={tenant} themePreview={themePreview} />
      <Inspector />
    </div>
  );
}

/**
 * Mobile shell. Canvas fills the viewport; palette + inspector live
 * in bottom-anchored Vaul `<Drawer>`s.
 *
 * Selection / drawer wiring:
 *
 *   - Tapping a block on the canvas selects it (highlight + toolbar)
 *     but does NOT open any drawer. The user can then drag the handle
 *     to reorder, use the inline ↑/↓/duplicate/delete icons, or tap
 *     the explicit "Edit" button to open the inspector drawer.
 *   - The "+ Add block" FAB opens the palette drawer.
 *   - Adding a block from the palette closes the palette drawer and
 *     auto-opens the inspector for the new block (Palette fires the
 *     `onBlockAdded` callback below after `addBlock` resolves).
 */
function BuilderMobile({
  palette,
  host,
  tenant,
  themePreview,
}: {
  palette: PaletteEntry[];
  host: TenantHostInfo;
  tenant: ResolvedTenant;
  themePreview: ThemePreviewAssets;
}) {
  const { selectBlock } = useBuilder();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  return (
    <>
      <div className="relative flex flex-1 flex-col overflow-hidden">
        <Canvas
          host={host}
          tenant={tenant}
          themePreview={themePreview}
          onConfigureBlock={(blockId) => {
            selectBlock(blockId);
            setInspectorOpen(true);
          }}
        />
        <Button
          type="button"
          size="lg"
          onClick={() => setPaletteOpen(true)}
          className="fixed right-4 bottom-4 z-30 h-12 rounded-full px-5 shadow-lg"
          aria-label="Add block"
        >
          <Plus className="size-4" />
          Add block
        </Button>
      </div>

      <Drawer open={paletteOpen} onOpenChange={setPaletteOpen}>
        <DrawerContent className="max-h-[80dvh]">
          <DrawerTitle className="sr-only">Add block</DrawerTitle>
          <DrawerDescription className="sr-only">
            Browse the catalog and tap a block to add it to this page.
          </DrawerDescription>
          <Palette
            palette={palette}
            onBlockAdded={() => {
              setPaletteOpen(false);
              setInspectorOpen(true);
            }}
          />
        </DrawerContent>
      </Drawer>

      <Drawer
        open={inspectorOpen}
        onOpenChange={(open) => {
          setInspectorOpen(open);
          // Closing the inspector clears the selection so the canvas
          // toolbar disappears and re-tapping the same block fires a
          // fresh selection event.
          if (!open) selectBlock(null);
        }}
      >
        <DrawerContent className="max-h-[80dvh]">
          <DrawerTitle className="sr-only">Inspect block</DrawerTitle>
          <DrawerDescription className="sr-only">
            Edit the selected block&apos;s properties.
          </DrawerDescription>
          <Inspector />
        </DrawerContent>
      </Drawer>
    </>
  );
}
