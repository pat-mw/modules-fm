'use client';

/**
 * Fonts picker — shared across light + dark modes. Writes the
 * selected Google Fonts family's full CSS stack to BOTH
 * `vars.light.font-{sans|display}` and `vars.dark.font-*` in one
 * call (mirrors the radius shared-mode pattern).
 *
 * Two rows: Sans and Display, each with:
 *   - A `cmdk`-based searchable combobox over the FULL Google
 *     Fonts catalogue (~1900 families). The curated 31 lead as a
 *     "Featured" group; the rest are grouped by category.
 *   - A "Custom…" row that flips to a free-text input for brand
 *     fonts that aren't on Google Fonts.
 *   - A Reset icon-button that clears the override.
 *
 * Lazy preview-rendering: items render in their own font-family
 * ONLY if that family is currently loaded by `useFontsPreviewLink`
 * (i.e., currently selected in the theme). Loading 1900
 * stylesheets to preview every option is exactly the failure the
 * `googleFontsHref` 5-cap is designed to prevent.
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
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@modules-fm/ui/components/command';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@modules-fm/ui/components/popover';
import { cn } from '@modules-fm/ui/lib/utils';

import {
  buildFontStack,
  CURATED_GOOGLE_FONTS,
  extractFontFamilies,
  type FontCategory,
  findCuratedByFamily,
  googleFontsHref,
  parseFontFamily,
} from '@modules-fm/tenant/fonts';
import { ALL_GOOGLE_FONTS } from '@modules-fm/tenant/google-fonts';
import type { ShadcnVarName } from '@modules-fm/tenant/theme';

type FontVar = Extract<
  ShadcnVarName,
  'font-sans' | 'font-display' | 'font-serif' | 'font-mono'
>;

const ROWS: { name: FontVar; label: string; helper: string }[] = [
  {
    name: 'font-sans',
    label: 'Body (--font-sans)',
    helper: 'Default for all text.',
  },
  {
    name: 'font-display',
    label: 'Display (--font-display)',
    helper: 'Headings and large typography.',
  },
  {
    name: 'font-serif',
    label: 'Serif (--font-serif)',
    helper: 'For prose / editorial blocks via `font-serif`.',
  },
  {
    name: 'font-mono',
    label: 'Mono (--font-mono)',
    helper: 'Code, prices, anything tabular via `font-mono`.',
  },
];

const CURATED_FAMILY_SET = new Set(CURATED_GOOGLE_FONTS.map((f) => f.family));

const CATEGORY_HEADINGS: { category: FontCategory; heading: string }[] = [
  { category: 'sans-serif', heading: 'Sans serif' },
  { category: 'serif', heading: 'Serif' },
  { category: 'display', heading: 'Display' },
  { category: 'monospace', heading: 'Monospace' },
  { category: 'handwriting', heading: 'Handwriting' },
];

const ALL_BY_CATEGORY: Record<
  FontCategory,
  { family: string; category: FontCategory }[]
> = (() => {
  const out: Record<FontCategory, { family: string; category: FontCategory }[]> = {
    'sans-serif': [],
    serif: [],
    display: [],
    monospace: [],
    handwriting: [],
  };
  for (const font of ALL_GOOGLE_FONTS) {
    if (CURATED_FAMILY_SET.has(font.family)) continue;
    out[font.category].push({ family: font.family, category: font.category });
  }
  return out;
})();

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

  // The trigger button's `style={{ fontFamily: value }}` only renders
  // in-family because the current value is always in `extractFontFamilies`
  // and therefore loaded by the preview link above. If anyone splits
  // "selected" from "loaded" later, the trigger silently falls back.
  const loadedFamilies = useMemo(() => {
    return new Set(
      extractFontFamilies({
        vars: { light: lightVars, dark: darkVars },
      }),
    );
  }, [
    lightVars['font-sans'],
    lightVars['font-display'],
    darkVars['font-sans'],
    darkVars['font-display'],
  ]);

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
          Search any Google Font, or type a custom family. Shared across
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
            loadedFamilies={loadedFamilies}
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
  loadedFamilies,
  setVar,
  resetVar,
}: {
  name: FontVar;
  label: string;
  helper: string;
  value: string;
  loadedFamilies: Set<string>;
  setVar: (name: ShadcnVarName, value: string) => void;
  resetVar: (name: ShadcnVarName) => void;
}) {
  const primary = useMemo(() => parseFontFamily(value).primary, [value]);
  const isCurated = primary ? Boolean(findCuratedByFamily(primary)) : false;
  const [customMode, setCustomMode] = useState<boolean>(() =>
    Boolean(primary && !isCurated),
  );
  const [open, setOpen] = useState(false);

  const displayName = primary ?? 'Default';

  const handlePickCurated = (family: string, stack: string) => {
    setVar(name, stack);
    setOpen(false);
  };

  const handlePickGoogle = (family: string, category: FontCategory) => {
    setVar(name, buildFontStack(family, category));
    setOpen(false);
  };

  const handleCustom = () => {
    setCustomMode(true);
    setOpen(false);
  };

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
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                role="combobox"
                aria-expanded={open}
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
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-80 p-0"
              // Match the trigger's width when reasonable; cap at 320px
              // so very wide cards don't get a stretched popover.
            >
              <Command>
                <CommandInput placeholder="Search fonts…" />
                <CommandList className="max-h-[24rem]">
                  <CommandEmpty>No fonts.</CommandEmpty>
                  <CommandGroup heading="Featured">
                    {CURATED_GOOGLE_FONTS.map((font) => (
                      <CommandItem
                        key={`featured-${font.family}`}
                        value={font.family}
                        onSelect={() =>
                          handlePickCurated(font.family, font.stack)
                        }
                      >
                        <span
                          className={cn(
                            'truncate',
                            primary === font.family && 'font-medium',
                          )}
                          style={
                            loadedFamilies.has(font.family)
                              ? { fontFamily: font.stack }
                              : undefined
                          }
                        >
                          {font.label}
                        </span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                  {CATEGORY_HEADINGS.map(({ category, heading }) => {
                    const fonts = ALL_BY_CATEGORY[category];
                    if (fonts.length === 0) return null;
                    return (
                      <CommandGroup key={category} heading={heading}>
                        {fonts.map((font) => (
                          <CommandItem
                            key={`${category}-${font.family}`}
                            value={font.family}
                            onSelect={() =>
                              handlePickGoogle(font.family, font.category)
                            }
                          >
                            <span
                              className={cn(
                                'truncate',
                                primary === font.family && 'font-medium',
                              )}
                              style={
                                loadedFamilies.has(font.family)
                                  ? {
                                      fontFamily: buildFontStack(
                                        font.family,
                                        font.category,
                                      ),
                                    }
                                  : undefined
                              }
                            >
                              {font.family}
                            </span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    );
                  })}
                  <CommandSeparator />
                  <CommandGroup>
                    <CommandItem value="__custom__" onSelect={handleCustom}>
                      <span className="italic">Custom…</span>
                    </CommandItem>
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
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
