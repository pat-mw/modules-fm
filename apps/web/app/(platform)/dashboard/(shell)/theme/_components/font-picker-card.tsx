'use client';

/**
 * Fonts picker — shared across light + dark modes. Writes the
 * selected Google Fonts family's full CSS stack to BOTH
 * `vars.light.font-{sans|display}` and `vars.dark.font-*` in one
 * call (mirrors the radius shared-mode pattern).
 *
 * Two rows: Sans and Display, each with:
 *   - A grouped dropdown combobox of curated Google Fonts
 *     families. Selecting writes the stack.
 *   - A "Custom…" item that flips the row to a free-text input
 *     for brand fonts that aren't in the curated list.
 *   - A Reset icon-button that clears the override.
 *
 * The actual font load (Google Fonts CDN `<link>`) is emitted on
 * the TENANT side by the layout at `apps/web/app/s/[host]/layout.tsx`;
 * this editor surface only sets the CSS variable. To make the
 * in-page preview reflect the selection without waiting for save,
 * a sibling client effect (see `useFontsPreviewLink`) injects a
 * matching `<link>` into the dashboard document head.
 */

import { ChevronDown, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { Button } from '@modules-fm/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@modules-fm/ui/components/dropdown-menu';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';
import { cn } from '@modules-fm/ui/lib/utils';

import {
  CURATED_GOOGLE_FONTS_BY_CATEGORY,
  extractFontFamilies,
  findCuratedByFamily,
  googleFontsHref,
  parseFontFamily,
} from '@modules-fm/tenant/fonts';
import type { ShadcnVarName } from '@modules-fm/tenant/theme';

type FontVar = Extract<ShadcnVarName, 'font-sans' | 'font-display'>;

const ROWS: { name: FontVar; label: string; helper: string }[] = [
  {
    name: 'font-sans',
    label: 'Body (--font-sans)',
    helper: 'Default for all text.',
  },
  {
    name: 'font-display',
    label: 'Display (--font-display)',
    helper: 'For headings and large typography.',
  },
];

export function FontPickerCard({
  lightVars,
  darkVars,
  setVar,
  resetVar,
}: {
  lightVars: Partial<Record<ShadcnVarName, string>>;
  darkVars: Partial<Record<ShadcnVarName, string>>;
  setVar: (name: ShadcnVarName, value: string) => void;
  resetVar: (name: ShadcnVarName) => void;
}) {
  // Load Google Fonts into the dashboard document for preview.
  // The tenant site handles its own loading via the layout.
  useFontsPreviewLink({ vars: { light: lightVars, dark: darkVars } });

  return (
    <section
      aria-labelledby="font-picker"
      className="bg-card text-card-foreground rounded-lg border p-4"
    >
      <header className="space-y-1 pb-3">
        <h2 id="font-picker" className="text-sm font-semibold">
          Fonts
        </h2>
        <p className="text-muted-foreground text-xs">
          Pick a Google Font or type any custom family. Shared across
          light and dark modes.
        </p>
      </header>
      <div className="space-y-4">
        {ROWS.map((row) => (
          <FontRow
            key={row.name}
            name={row.name}
            label={row.label}
            helper={row.helper}
            value={lightVars[row.name] ?? darkVars[row.name] ?? ''}
            setVar={setVar}
            resetVar={resetVar}
          />
        ))}
      </div>
    </section>
  );
}

function FontRow({
  name,
  label,
  helper,
  value,
  setVar,
  resetVar,
}: {
  name: FontVar;
  label: string;
  helper: string;
  value: string;
  setVar: (name: ShadcnVarName, value: string) => void;
  resetVar: (name: ShadcnVarName) => void;
}) {
  const primary = useMemo(() => parseFontFamily(value).primary, [value]);
  const isCurated = primary ? Boolean(findCuratedByFamily(primary)) : false;
  const [customMode, setCustomMode] = useState<boolean>(() =>
    Boolean(primary && !isCurated),
  );

  const displayName = primary ?? 'Default';

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <Label className="text-xs">{label}</Label>
        <span className="text-muted-foreground text-[10px]">{helper}</span>
      </div>
      {customMode ? (
        <div className="flex items-center gap-2">
          <Input
            defaultValue={value}
            placeholder='"Brand Sans", ui-sans-serif, system-ui, sans-serif'
            spellCheck={false}
            className="font-mono text-xs"
            onBlur={(e) => {
              const next = e.currentTarget.value.trim();
              if (next === value) return;
              setVar(name, next);
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setCustomMode(false);
              resetVar(name);
            }}
          >
            Back
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => resetVar(name)}
            title="Reset to default"
          >
            <RotateCcw className="size-3.5" />
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                className="h-9 flex-1 justify-between"
              >
                <span
                  className="truncate"
                  style={{ fontFamily: value || undefined }}
                >
                  {displayName}
                </span>
                <ChevronDown className="size-3.5 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="max-h-80 w-64 overflow-auto">
              {(
                ['sans-serif', 'serif', 'display', 'monospace'] as const
              ).map((category) => (
                <div key={category}>
                  <DropdownMenuLabel className="text-muted-foreground text-xs uppercase tracking-wide">
                    {categoryLabel(category)}
                  </DropdownMenuLabel>
                  {CURATED_GOOGLE_FONTS_BY_CATEGORY[category].map((font) => (
                    <DropdownMenuItem
                      key={font.family}
                      onSelect={() => setVar(name, font.stack)}
                    >
                      <span
                        className={cn(
                          'truncate',
                          primary === font.family && 'font-medium',
                        )}
                        style={{ fontFamily: font.stack }}
                      >
                        {font.label}
                      </span>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                </div>
              ))}
              <DropdownMenuItem onSelect={() => setCustomMode(true)}>
                <span className="italic">Custom…</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => resetVar(name)}
            disabled={!primary}
            title={primary ? 'Reset to default' : 'No override set'}
            className={cn(!primary && 'opacity-30')}
          >
            <RotateCcw className="size-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}

function categoryLabel(category: 'sans-serif' | 'serif' | 'display' | 'monospace') {
  switch (category) {
    case 'sans-serif':
      return 'Sans-serif';
    case 'serif':
      return 'Serif';
    case 'display':
      return 'Display';
    case 'monospace':
      return 'Monospace';
  }
}

/**
 * Mount / update a `<link rel="stylesheet">` pointing at
 * `fonts.googleapis.com/css2` for every family referenced by the
 * current theme. Scoped to this single `<link>` node via
 * `data-modules-fm-theme-fonts`. Runs only on the client — the
 * tenant site has its own server-rendered equivalent in
 * `apps/web/app/s/[host]/layout.tsx`.
 */
function useFontsPreviewLink(theme: {
  vars: { light?: Record<string, string>; dark?: Record<string, string> };
}) {
  // Re-run whenever any font family changes. Using extracted
  // families as the dep avoids churn on unrelated theme edits.
  const families = useMemo(
    () => extractFontFamilies(theme),
    [theme.vars.light?.['font-sans'], theme.vars.light?.['font-display'], theme.vars.dark?.['font-sans'], theme.vars.dark?.['font-display']],
  );

  useEffect(() => {
    const href = googleFontsHref(families);
    const id = '__modules-fm-theme-fonts-preview';
    const existing = document.getElementById(id) as HTMLLinkElement | null;
    if (!href) {
      existing?.remove();
      return;
    }
    if (existing) {
      if (existing.href !== href) existing.href = href;
      return;
    }
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
  }, [families]);
}
