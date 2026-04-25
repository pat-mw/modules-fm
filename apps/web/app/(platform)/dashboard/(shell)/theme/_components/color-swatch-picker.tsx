'use client';

/**
 * Compact swatch + popover color picker. The trigger renders a small
 * square showing the current value (any CSS color string — `oklch(...)`,
 * `rgb(...)`, hex). Clicking opens a popover with:
 *
 *   - A row of preset shadcn-friendly hues for one-click selection.
 *   - The user's saved colors (persisted to `localStorage` under
 *     `modules-fm:theme-color-history`, last 8 used).
 *   - A native `<input type="color">` for free-form sRGB picking.
 *   - A text input + Save button for typing raw `oklch(...)` / hex /
 *     rgb values directly (covers OKLCH's wider gamut, since the
 *     native picker is sRGB-hex only).
 *
 * Native-picker selections are saved as `#rrggbb` because that's the
 * shape the browser emits. Hex and `oklch(...)` both round-trip
 * unchanged through the serializer + tenant render — the saved
 * theme can mix forms freely.
 *
 * The pattern is adapted from the GradientPicker reference at
 * `farrago-app/docs/gradient-picker-component.md`. Solid-only mode;
 * gradients/images aren't part of the v1 theme model.
 */

import { Check, Pipette } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { Button } from '@modules-fm/ui/components/button';
import { Input } from '@modules-fm/ui/components/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@modules-fm/ui/components/popover';
import { cn } from '@modules-fm/ui/lib/utils';

const PRESET_PALETTE = [
  '#000000',
  '#ffffff',
  '#f43f5e', // rose
  '#ef4444', // red
  '#f97316', // orange
  '#eab308', // yellow
  '#22c55e', // green
  '#10b981', // emerald
  '#06b6d4', // cyan
  '#3b82f6', // blue
  '#6366f1', // indigo
  '#8b5cf6', // violet
  '#a855f7', // purple
  '#ec4899', // pink
];

const HISTORY_KEY = 'modules-fm:theme-color-history';
const HISTORY_LIMIT = 8;

function isHex6(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function loadHistory(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === 'string');
  } catch {
    return [];
  }
}

function saveHistory(colors: string[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(colors));
  } catch {
    // localStorage can throw in private mode / when full; non-fatal
  }
}

function pushHistory(value: string): string[] {
  const current = loadHistory();
  const without = current.filter((c) => c !== value);
  const next = [value, ...without].slice(0, HISTORY_LIMIT);
  saveHistory(next);
  return next;
}

export function ColorSwatchPicker({
  value,
  placeholder,
  onChange,
  className,
}: {
  /** Current CSS color value. Any valid CSS color string. */
  value: string;
  /** Default value to show in the swatch when `value` is empty. */
  placeholder?: string;
  onChange: (next: string) => void;
  className?: string;
}) {
  const [history, setHistory] = useState<string[]>([]);
  const [draftText, setDraftText] = useState(value);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open) {
      setHistory(loadHistory());
      setDraftText(value);
    }
  }, [open, value]);

  // Visual swatch background. Always shows the *displayed* value
  // (placeholder when empty), not the draft text the user is typing.
  const swatchBg = value || placeholder || 'transparent';

  // Native picker accepts only `#rrggbb`. If the current value is
  // already hex, default to that; otherwise the input shows white
  // (browser default) and the user picks from there. The actual
  // saved value is the hex the picker emits.
  const nativePickerValue = useMemo(() => {
    return isHex6(value) ? value : '#ffffff';
  }, [value]);

  const commit = (next: string) => {
    const trimmed = next.trim();
    if (!trimmed) {
      onChange('');
      setOpen(false);
      return;
    }
    onChange(trimmed);
    setHistory(pushHistory(trimmed));
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Pick color"
          className={cn(
            'border-input ring-offset-background focus-visible:ring-ring/50 hover:border-ring/50 inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md border bg-transparent transition-colors focus-visible:ring-[3px] focus-visible:outline-none',
            className,
          )}
        >
          <span
            aria-hidden="true"
            className="size-5 rounded-sm border border-black/10"
            style={{ background: swatchBg }}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72" align="start">
        <div className="space-y-3">
          <div className="space-y-1.5">
            <p className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
              Presets
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Pick ${c}`}
                  onClick={() => commit(c)}
                  className="hover:ring-ring size-6 rounded-md border border-black/10 transition-shadow hover:ring-2"
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>

          {history.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
                Recent
              </p>
              <div className="flex flex-wrap gap-1.5">
                {history.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Pick ${c}`}
                    onClick={() => commit(c)}
                    className="hover:ring-ring size-6 rounded-md border border-black/10 transition-shadow hover:ring-2"
                    style={{ background: c }}
                    title={c}
                  />
                ))}
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <p className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
              Custom
            </p>
            <div className="flex items-center gap-2">
              <label className="border-input relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md border">
                <Pipette className="text-muted-foreground size-4" />
                <input
                  type="color"
                  value={nativePickerValue}
                  onChange={(e) => commit(e.currentTarget.value)}
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                  aria-label="Native color picker"
                />
              </label>
              <Input
                value={draftText}
                placeholder={placeholder ?? 'oklch(0.7 0.2 30)'}
                spellCheck={false}
                onChange={(e) => setDraftText(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commit(draftText);
                  }
                }}
                className="font-mono text-xs"
              />
              <Button
                type="button"
                variant="default"
                size="icon-sm"
                onClick={() => commit(draftText)}
                disabled={draftText.trim() === value.trim()}
                aria-label="Apply color"
              >
                <Check className="size-3.5" />
              </Button>
            </div>
            <p className="text-muted-foreground text-[10px]">
              Accepts <code>oklch(...)</code>, <code>#hex</code>, or{' '}
              <code>rgb(...)</code>.
            </p>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
