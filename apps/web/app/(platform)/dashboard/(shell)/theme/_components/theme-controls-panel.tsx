'use client';

/**
 * Left-panel controls for the theme editor. Renders one input row
 * per variable in `THEME_VAR_GROUPS`, with per-variable Reset.
 *
 * State model:
 *   - The parent `<ThemeEditor>` owns the full in-progress
 *     `TenantTheme` and passes (value, setVar, resetVar, activeMode)
 *     handlers through here.
 *   - `MODE_SHARED_VARS` (radius, font-*) write to both modes'
 *     maps in one `setVar` call so the artist never has to
 *     duplicate a radius edit.
 *   - Font inputs are rendered here as plain text for update_03
 *     (the curated Google Fonts picker arrives in update_04);
 *     they still write to both modes in one go via
 *     `MODE_SHARED_VAR_SET`.
 */

import { RotateCcw } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';
import { cn } from '@modules-fm/ui/lib/utils';

import {
  MODE_SHARED_VAR_SET,
  SHADCN_DEFAULTS,
  THEME_VAR_GROUPS,
  type ShadcnVarName,
} from '@modules-fm/tenant/theme';

import type { Mode } from './mode-switcher';

export type VarSetter = (name: ShadcnVarName, value: string) => void;
export type VarResetter = (name: ShadcnVarName) => void;

export function ThemeControlsPanel({
  mode,
  lightVars,
  darkVars,
  setVar,
  resetVar,
}: {
  mode: Mode;
  lightVars: Partial<Record<ShadcnVarName, string>>;
  darkVars: Partial<Record<ShadcnVarName, string>>;
  setVar: VarSetter;
  resetVar: VarResetter;
}) {
  const activeMap = mode === 'light' ? lightVars : darkVars;
  const defaults = SHADCN_DEFAULTS[mode];

  return (
    <div className="space-y-6">
      {THEME_VAR_GROUPS.map((group) => (
        <section
          key={group.label}
          className="space-y-3"
          aria-labelledby={`group-${group.label}`}
        >
          <h2
            id={`group-${group.label}`}
            className="text-muted-foreground text-xs font-semibold tracking-wide uppercase"
          >
            {group.label}
            {group.vars.some((v) => MODE_SHARED_VAR_SET.has(v)) ? (
              <span className="text-muted-foreground/70 ml-2 font-normal lowercase tracking-normal">
                shared across modes
              </span>
            ) : null}
          </h2>
          <div className="space-y-2">
            {group.vars.map((name) => (
              <VarRow
                key={name}
                name={name}
                value={activeMap[name] ?? ''}
                placeholder={defaults[name]}
                onSet={(value) => setVar(name, value)}
                onReset={() => resetVar(name)}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function VarRow({
  name,
  value,
  placeholder,
  onSet,
  onReset,
}: {
  name: ShadcnVarName;
  value: string;
  placeholder: string;
  onSet: (value: string) => void;
  onReset: () => void;
}) {
  const isOverridden = value.length > 0;

  return (
    <div className="grid grid-cols-[9rem_1fr_auto] items-center gap-2">
      <Label
        htmlFor={`var-${name}`}
        className="font-mono text-xs"
        title={`CSS variable: --${name}`}
      >
        --{name}
      </Label>
      <Input
        id={`var-${name}`}
        // Defaulting to uncontrolled-feeling UX: blur commits the edit
        // so the parent's debounced save runs per-blur, not per-keystroke.
        // (`defaultValue` would disconnect us from Reset; use a key-pinned
        // controlled input instead — `key` reflows the DOM input when the
        // external value changes, e.g. after Reset or preset import.)
        key={`${name}-${value}`}
        defaultValue={value}
        placeholder={placeholder}
        spellCheck={false}
        className="font-mono text-xs"
        onBlur={(event) => {
          const next = event.currentTarget.value.trim();
          if (next === value) return;
          onSet(next);
        }}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={onReset}
        disabled={!isOverridden}
        title={
          isOverridden ? 'Reset to default' : 'No override set'
        }
        className={cn(!isOverridden && 'opacity-30')}
      >
        <RotateCcw className="size-3.5" />
        <span className="sr-only">Reset {name}</span>
      </Button>
    </div>
  );
}
