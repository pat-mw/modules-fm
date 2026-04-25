'use client';

/**
 * Tweakcn-style categorized colour controls. Each category is a
 * collapsible accordion item. Only the high-priority categories
 * (Primary, Secondary, Base, Border & Input) start expanded; the
 * rest are collapsed by default.
 *
 * Categories regroup the curated `SHADCN_VAR_NAMES` set into the
 * shape artists expect to see (one accordion per semantic group)
 * — distinct from `THEME_VAR_GROUPS` in `@modules-fm/tenant/theme`,
 * which is a less granular split used by other consumers. Editor-
 * only structure lives here.
 *
 * Each row pairs the existing per-mode `setVar` / `resetVar`
 * handlers with `<ColorSwatchPicker>` for visual selection (native
 * picker + saved colors + free-text input). Non-color vars
 * (`radius`, `font-*`) live in other tabs.
 */

import { RotateCcw } from 'lucide-react';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@modules-fm/ui/components/accordion';
import { Button } from '@modules-fm/ui/components/button';
import { Label } from '@modules-fm/ui/components/label';
import { cn } from '@modules-fm/ui/lib/utils';

import {
  SHADCN_DEFAULTS,
  type ShadcnVarName,
} from '@modules-fm/tenant/theme';

import { ColorSwatchPicker } from './color-swatch-picker';
import type { Mode } from './mode-switcher';

type CategoryId =
  | 'primary'
  | 'secondary'
  | 'accent'
  | 'base'
  | 'card'
  | 'popover'
  | 'muted'
  | 'destructive'
  | 'border-input'
  | 'chart'
  | 'sidebar';

type Category = {
  id: CategoryId;
  label: string;
  vars: readonly ShadcnVarName[];
  /** Friendly label for each var. Falls back to `--<name>` when missing. */
  varLabels?: Partial<Record<ShadcnVarName, string>>;
};

// Order: untagged/base vars first (background, foreground, border,
// input, ring) — these are the page-level surface most artists
// expect to edit first. Tagged groups (Primary, Secondary, …)
// follow. Sidebar + Data viz sit at the bottom because they apply
// to specific surfaces only.
const CATEGORIES: readonly Category[] = [
  {
    id: 'base',
    label: 'Base',
    vars: ['background', 'foreground'],
    varLabels: {
      background: 'Background',
      foreground: 'Foreground',
    },
  },
  {
    id: 'border-input',
    label: 'Border & Input',
    vars: ['border', 'input', 'ring'],
    varLabels: {
      border: 'Border',
      input: 'Input',
      ring: 'Ring',
    },
  },
  {
    id: 'primary',
    label: 'Primary',
    vars: ['primary', 'primary-foreground'],
    varLabels: {
      primary: 'Background',
      'primary-foreground': 'Foreground',
    },
  },
  {
    id: 'secondary',
    label: 'Secondary',
    vars: ['secondary', 'secondary-foreground'],
    varLabels: {
      secondary: 'Background',
      'secondary-foreground': 'Foreground',
    },
  },
  {
    id: 'accent',
    label: 'Accent',
    vars: ['accent', 'accent-foreground'],
    varLabels: {
      accent: 'Background',
      'accent-foreground': 'Foreground',
    },
  },
  {
    id: 'muted',
    label: 'Muted',
    vars: ['muted', 'muted-foreground'],
    varLabels: {
      muted: 'Background',
      'muted-foreground': 'Foreground',
    },
  },
  {
    id: 'card',
    label: 'Card',
    vars: ['card', 'card-foreground'],
    varLabels: {
      card: 'Background',
      'card-foreground': 'Foreground',
    },
  },
  {
    id: 'popover',
    label: 'Popover',
    vars: ['popover', 'popover-foreground'],
    varLabels: {
      popover: 'Background',
      'popover-foreground': 'Foreground',
    },
  },
  {
    id: 'destructive',
    label: 'Destructive',
    vars: ['destructive', 'destructive-foreground'],
    varLabels: {
      destructive: 'Background',
      'destructive-foreground': 'Foreground',
    },
  },
  {
    id: 'chart',
    label: 'Data viz',
    vars: ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5'],
    varLabels: {
      'chart-1': 'Chart 1',
      'chart-2': 'Chart 2',
      'chart-3': 'Chart 3',
      'chart-4': 'Chart 4',
      'chart-5': 'Chart 5',
    },
  },
  {
    id: 'sidebar',
    label: 'Sidebar',
    vars: [
      'sidebar',
      'sidebar-foreground',
      'sidebar-primary',
      'sidebar-primary-foreground',
      'sidebar-accent',
      'sidebar-accent-foreground',
      'sidebar-border',
      'sidebar-ring',
    ],
    varLabels: {
      sidebar: 'Background',
      'sidebar-foreground': 'Foreground',
      'sidebar-primary': 'Primary',
      'sidebar-primary-foreground': 'Primary foreground',
      'sidebar-accent': 'Accent',
      'sidebar-accent-foreground': 'Accent foreground',
      'sidebar-border': 'Border',
      'sidebar-ring': 'Ring',
    },
  },
];

const DEFAULT_OPEN: CategoryId[] = ['base'];

export function ColorCategoriesPanel({
  mode,
  lightVars,
  darkVars,
  setVar,
  resetVar,
}: {
  mode: Mode;
  lightVars: Partial<Record<ShadcnVarName, string>>;
  darkVars: Partial<Record<ShadcnVarName, string>>;
  setVar: (name: ShadcnVarName, value: string) => void;
  resetVar: (name: ShadcnVarName) => void;
}) {
  const activeMap = mode === 'light' ? lightVars : darkVars;
  const defaults = SHADCN_DEFAULTS[mode];

  return (
    <Accordion
      type="multiple"
      defaultValue={DEFAULT_OPEN}
      className="w-full"
    >
      {CATEGORIES.map((category) => (
        <AccordionItem key={category.id} value={category.id}>
          <AccordionTrigger className="px-1 py-3 text-xs font-semibold tracking-wide uppercase">
            <span className="flex items-center gap-2">
              <CategorySwatchStack
                vars={category.vars}
                activeMap={activeMap}
                defaults={defaults}
              />
              {category.label}
            </span>
          </AccordionTrigger>
          <AccordionContent className="space-y-2 px-1 pb-3">
            {category.vars.map((name) => (
              <ColorRow
                key={name}
                name={name}
                label={category.varLabels?.[name]}
                value={activeMap[name] ?? ''}
                placeholder={defaults[name]}
                onSet={(next) => setVar(name, next)}
                onReset={() => resetVar(name)}
              />
            ))}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

/**
 * Mini stack of swatch dots in the category header so the artist
 * can scan which categories carry which palette without expanding
 * each one. Up to 3 swatches; chart and sidebar collapse extras.
 */
function CategorySwatchStack({
  vars,
  activeMap,
  defaults,
}: {
  vars: readonly ShadcnVarName[];
  activeMap: Partial<Record<ShadcnVarName, string>>;
  defaults: Record<ShadcnVarName, string>;
}) {
  const samples = vars.slice(0, 3);
  return (
    <span className="inline-flex -space-x-1">
      {samples.map((name) => {
        const color = activeMap[name] ?? defaults[name];
        return (
          <span
            key={name}
            aria-hidden="true"
            className="size-3.5 rounded-full border border-black/15"
            style={{ background: color }}
          />
        );
      })}
    </span>
  );
}

function ColorRow({
  name,
  label,
  value,
  placeholder,
  onSet,
  onReset,
}: {
  name: ShadcnVarName;
  label: string | undefined;
  value: string;
  placeholder: string;
  onSet: (value: string) => void;
  onReset: () => void;
}) {
  const isOverridden = value.length > 0;
  const displayValue = value || placeholder;

  return (
    <div className="flex items-center gap-2">
      <ColorSwatchPicker
        value={value}
        placeholder={placeholder}
        onChange={onSet}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Label
          htmlFor={`var-${name}`}
          className="text-foreground text-xs font-medium"
          title={`CSS variable: --${name}`}
        >
          {label ?? `--${name}`}
        </Label>
        <span
          id={`var-${name}`}
          className="text-muted-foreground truncate font-mono text-[10px]"
          title={displayValue}
        >
          {displayValue}
        </span>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={onReset}
        disabled={!isOverridden}
        title={isOverridden ? 'Reset to default' : 'No override set'}
        className={cn(!isOverridden && 'opacity-30')}
      >
        <RotateCcw className="size-3.5" />
        <span className="sr-only">Reset {name}</span>
      </Button>
    </div>
  );
}
