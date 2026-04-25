'use client';

/**
 * Preset paste importer. Accepts:
 *   - shadcn registry JSON (`{ cssVars: { light, dark } }` —
 *     what /create, tweakcn, shadcn studio, etc. emit)
 *   - bare `{ light, dark }` JSON
 *   - raw CSS with a `:root { … }` block + optional `.dark { … }`
 *     or `@media (prefers-color-scheme: dark) { :root { … } }`
 *
 * Parsing is entirely client-side via `parseThemePreset`. The
 * server round-trip happens when the artist clicks Apply — the
 * parent editor's debounced save handles it through the normal
 * path, so unknown-variable / hostile-value handling is identical
 * to typed edits.
 */

import { AlertCircle, ClipboardPaste, FileDown, Info } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Button } from '@modules-fm/ui/components/button';
import { Label } from '@modules-fm/ui/components/label';
import { Textarea } from '@modules-fm/ui/components/textarea';
import { cn } from '@modules-fm/ui/lib/utils';

import {
  parseThemePreset,
  type AcceptedVarName,
  type ParseThemePresetResult,
} from '@modules-fm/tenant/theme';

type VarMap = Partial<Record<AcceptedVarName, string>>;

export function PresetImportCard({
  currentLight,
  currentDark,
  onApply,
}: {
  currentLight: VarMap;
  currentDark: VarMap;
  /**
   * Replace the editor's theme with the provided vars. When
   * `replace` is true, the editor discards existing overrides not
   * mentioned in the paste; when false, the paste merges on top
   * (existing keys stay unless the paste overwrites them).
   */
  onApply: (vars: { light?: VarMap; dark?: VarMap }, replace: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState('');
  const [replace, setReplace] = useState(false);

  const preview: ParseThemePresetResult | null = useMemo(() => {
    if (raw.trim().length === 0) return null;
    return parseThemePreset(raw);
  }, [raw]);

  if (!open) {
    return (
      <section className="bg-card text-card-foreground rounded-lg border p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold">Import a preset</h2>
            <p className="text-muted-foreground text-xs">
              Paste a theme from{' '}
              <a
                href="https://ui.shadcn.com/create"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2"
              >
                shadcn/create
              </a>
              ,{' '}
              <a
                href="https://tweakcn.com"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2"
              >
                tweakcn
              </a>
              , or any shadcn-compatible generator.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOpen(true)}
          >
            <ClipboardPaste className="size-3.5" />
            Paste preset
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-card text-card-foreground space-y-3 rounded-lg border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold">Import a preset</h2>
          <p className="text-muted-foreground text-xs">
            Paste the JSON registry format or a <code>:root { '{…}' }</code> CSS
            block. Unknown variables and unsafe values are skipped with a
            warning.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setOpen(false);
            setRaw('');
          }}
        >
          Close
        </Button>
      </div>

      <div className="space-y-2">
        <Label htmlFor="preset-textarea" className="sr-only">
          Preset paste input
        </Label>
        <Textarea
          id="preset-textarea"
          value={raw}
          onChange={(e) => setRaw(e.currentTarget.value)}
          placeholder='Paste here — e.g. { "cssVars": { "light": { "primary": "oklch(…)", … }, "dark": { … } } }'
          className="h-40 font-mono text-xs"
          spellCheck={false}
        />
      </div>

      {preview ? (
        <PreviewPanel
          result={preview}
          currentLight={currentLight}
          currentDark={currentDark}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="text-muted-foreground inline-flex cursor-pointer items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={replace}
            onChange={(e) => setReplace(e.currentTarget.checked)}
            className="size-3.5"
          />
          Replace existing overrides (don&apos;t merge)
        </label>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRaw('')}
            disabled={raw.length === 0}
          >
            Clear
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!preview?.ok}
            onClick={() => {
              if (!preview?.ok) return;
              onApply(preview.vars, replace);
              setOpen(false);
              setRaw('');
            }}
          >
            <FileDown className="size-3.5" />
            Apply
          </Button>
        </div>
      </div>
    </section>
  );
}

function PreviewPanel({
  result,
  currentLight,
  currentDark,
}: {
  result: ParseThemePresetResult;
  currentLight: VarMap;
  currentDark: VarMap;
}) {
  if (!result.ok) {
    return (
      <div className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-md border p-3 text-xs">
        <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
        <div>
          <p className="font-medium">Couldn&apos;t parse the paste</p>
          <p className="text-destructive/90 mt-0.5">{result.error}</p>
        </div>
      </div>
    );
  }

  const { vars, warnings } = result;
  const lightCount = vars.light ? Object.keys(vars.light).length : 0;
  const darkCount = vars.dark ? Object.keys(vars.dark).length : 0;

  return (
    <div className="space-y-2 text-xs">
      <div className="text-muted-foreground flex items-center gap-2">
        <Info className="size-3.5" />
        <span>
          Detected{' '}
          <strong className="text-foreground">{lightCount}</strong> light
          variable{lightCount === 1 ? '' : 's'} and{' '}
          <strong className="text-foreground">{darkCount}</strong> dark
          variable{darkCount === 1 ? '' : 's'}.
        </span>
      </div>

      {warnings.length > 0 ? (
        <ul className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 space-y-0.5 rounded-md border p-2 text-[11px]">
          {warnings.slice(0, 6).map((w, i) => (
            <li key={i} className="flex items-start gap-1.5">
              <AlertCircle className="mt-0.5 size-3 shrink-0" />
              <span>{w}</span>
            </li>
          ))}
          {warnings.length > 6 ? (
            <li className="opacity-70">
              … and {warnings.length - 6} more warnings
            </li>
          ) : null}
        </ul>
      ) : null}

      <DiffSummary
        schemeLabel="Light"
        current={currentLight}
        next={vars.light ?? {}}
      />
      <DiffSummary
        schemeLabel="Dark"
        current={currentDark}
        next={vars.dark ?? {}}
      />
    </div>
  );
}

function DiffSummary({
  schemeLabel,
  current,
  next,
}: {
  schemeLabel: string;
  current: VarMap;
  next: VarMap;
}) {
  const entries = Object.entries(next);
  if (entries.length === 0) return null;

  const added = entries.filter(([k]) => !(k in current));
  const changed = entries.filter(
    ([k, v]) => k in current && current[k as AcceptedVarName] !== v,
  );
  const unchanged = entries.filter(
    ([k, v]) => k in current && current[k as AcceptedVarName] === v,
  );

  return (
    <div className="rounded-md border p-2">
      <p className="text-muted-foreground mb-1 text-[11px] font-medium uppercase tracking-wide">
        {schemeLabel}: {entries.length} variable{entries.length === 1 ? '' : 's'}
        {added.length > 0 ? ` · ${added.length} new` : ''}
        {changed.length > 0 ? ` · ${changed.length} changed` : ''}
        {unchanged.length > 0 ? ` · ${unchanged.length} same` : ''}
      </p>
      <ul className="space-y-0.5">
        {[...added, ...changed].slice(0, 8).map(([k, v]) => (
          <li key={k} className="font-mono">
            <span className="text-muted-foreground">--{k}:</span>{' '}
            <span
              className={cn(
                'break-all',
                added.some(([n]) => n === k)
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400',
              )}
            >
              {v}
            </span>
          </li>
        ))}
        {added.length + changed.length > 8 ? (
          <li className="text-muted-foreground">
            … and {added.length + changed.length - 8} more
          </li>
        ) : null}
      </ul>
    </div>
  );
}
