'use client';

/**
 * Scoped shadcn-primitive preview. Renders a small surface of
 * primitives that covers every colour variable and the radius —
 * a quick validation surface that doesn't require the iframe
 * preview (which lands in update_06).
 *
 * The injected CSS is scoped to `[data-theme-preview]` so the
 * overrides don't touch dashboard chrome. Dark mode is
 * triggered by adding the `.dark` class to the scope wrapper,
 * which is how shadcn's own primitives activate their
 * dark-mode variants.
 */

import { useMemo } from 'react';

import { Button } from '@modules-fm/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@modules-fm/ui/components/card';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';
import { cn } from '@modules-fm/ui/lib/utils';

import {
  serializeThemeToCss,
  type SerializableTheme,
} from '@modules-fm/tenant/theme';

import type { Mode } from './mode-switcher';

const SCOPE = '[data-theme-preview]';

export function ComponentsPreviewPanel({
  theme,
  mode,
}: {
  theme: SerializableTheme;
  mode: Mode;
}) {
  // Preview always shows the CURRENT mode without relying on the
  // visitor's OS preference — same rule as the iframe preview in
  // update_06. `dark-as-root` emits the dark vars under the scope
  // without the `@media` wrapper.
  const css = useMemo(
    () =>
      serializeThemeToCss(theme, {
        scope: SCOPE,
        mode: mode === 'dark' ? 'dark-as-root' : 'light-only',
      }),
    [theme, mode],
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div
        data-theme-preview=""
        className={cn(
          // Preview is its own styling island: `bg-background
          // text-foreground` pulls the tenant vars inside the
          // scope, so flipping between modes re-paints everything.
          // Mirrors `<InlineSitePreviewPanel>` — the scroll
          // container lives INSIDE the data-theme-preview wrapper
          // so the scrollbar track + thumb pick up tenant vars
          // and the panel can grow taller than the right column.
          'bg-background text-foreground flex min-h-0 flex-1 overflow-hidden rounded-lg border',
          mode === 'dark' && 'dark',
        )}
      >
        <div className="min-h-0 w-full flex-1 space-y-6 overflow-y-auto p-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="destructive">Destructive</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="link">Link</Button>
            </div>
          </div>

          <div className="space-y-1">
            <h3
              className="text-2xl font-semibold leading-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Display heading
            </h3>
            <p style={{ fontFamily: 'var(--font-sans)' }}>
              Body text uses --font-sans. Edit fonts above to see a live
              typography preview.
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Upcoming show</CardTitle>
              <CardDescription>
                A card preview pulling in background, foreground, card,
                and border vars — plus the primary colour for the CTA.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="preview-input">Email</Label>
                <Input
                  id="preview-input"
                  placeholder="artist@modules.fm"
                  autoComplete="off"
                />
              </div>
              <p className="text-muted-foreground text-sm">
                Muted foreground text for secondary information.
              </p>
            </CardContent>
            <CardFooter className="justify-between">
              <Button size="sm">Get tickets</Button>
              <Button size="sm" variant="outline">
                Add to calendar
              </Button>
            </CardFooter>
          </Card>

          <ChartPalette />
          <ShadowPalette />
          <SidebarPalette />
        </div>
      </div>
    </div>
  );
}

function ShadowPalette() {
  // Live preview of the 8-step shadow scale. Each box reads
  // `box-shadow: var(--shadow-*)` from the cascade — because
  // this lives inside the `[data-theme-preview]` wrapper, the
  // resolved values pick up the artist's edits to the shadow
  // components in the Other tab. Component edits cascade to
  // all 7 boxes via the calc() templates declared in
  // `globals.css`'s `@theme` block.
  const STEPS = [
    { name: '2xs', cssVar: '--shadow-2xs' },
    { name: 'xs', cssVar: '--shadow-xs' },
    { name: 'sm', cssVar: '--shadow-sm' },
    { name: 'md', cssVar: '--shadow-md' },
    { name: 'lg', cssVar: '--shadow-lg' },
    { name: 'xl', cssVar: '--shadow-xl' },
    { name: '2xl', cssVar: '--shadow-2xl' },
  ] as const;
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
        Shadow
      </p>
      <div className="flex flex-wrap gap-3">
        {STEPS.map((step) => (
          <div key={step.name} className="flex flex-col items-center gap-1.5">
            <div
              className="bg-card size-12 rounded-md"
              style={{ boxShadow: `var(${step.cssVar})` }}
              aria-label={step.cssVar}
            />
            <span className="text-muted-foreground font-mono text-[10px]">
              {step.name}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ChartPalette() {
  // Quick visual read on chart-1..5 without actually rendering
  // a chart. Simple colour squares are enough for the artist to
  // spot a colour-clash.
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
        Data viz
      </p>
      <div className="flex gap-2">
        {([1, 2, 3, 4, 5] as const).map((i) => (
          <div
            key={i}
            className="size-10 rounded"
            style={{ backgroundColor: `var(--chart-${i})` }}
            title={`--chart-${i}`}
            aria-label={`--chart-${i}`}
          />
        ))}
      </div>
    </div>
  );
}

function SidebarPalette() {
  // Sidebar vars preview: renders a minimal side-rail so sidebar /
  // sidebar-primary / sidebar-accent are all visible at a glance.
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
        Sidebar
      </p>
      <div className="flex overflow-hidden rounded-md border">
        <div
          className="w-28 space-y-2 p-3"
          style={{
            backgroundColor: 'var(--sidebar)',
            color: 'var(--sidebar-foreground)',
            borderRight: '1px solid var(--sidebar-border)',
          }}
        >
          <div
            className="rounded px-2 py-1 text-xs"
            style={{
              backgroundColor: 'var(--sidebar-primary)',
              color: 'var(--sidebar-primary-foreground)',
            }}
          >
            Primary
          </div>
          <div
            className="rounded px-2 py-1 text-xs"
            style={{
              backgroundColor: 'var(--sidebar-accent)',
              color: 'var(--sidebar-accent-foreground)',
            }}
          >
            Accent
          </div>
        </div>
        <div className="flex-1 p-3 text-xs" style={{ color: 'var(--foreground)' }}>
          Page content
        </div>
      </div>
    </div>
  );
}
