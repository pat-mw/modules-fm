'use client';

/**
 * "Other" tab — non-colour, non-typography controls. Today: the
 * radius slider + the shadow controls. Spacing / tracking
 * controls are still future work (round-trip through
 * `ACCEPTED_EXTRA_VAR_NAMES` for tweakcn paste compatibility,
 * but no UI yet).
 *
 * Radius and the shadow components are all `MODE_SHARED_VARS` —
 * writes to both light and dark maps in one `setVar` call, so
 * the controls are mode-agnostic.
 */

import { RotateCcw } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';
import { Label } from '@modules-fm/ui/components/label';
import { Slider } from '@modules-fm/ui/components/slider';
import { Switch } from '@modules-fm/ui/components/switch';
import { cn } from '@modules-fm/ui/lib/utils';

import {
  SHADCN_DEFAULTS,
  type AcceptedVarName,
  type ShadcnVarName,
} from '@modules-fm/tenant/theme';

import { ShadowControlsCard } from './shadow-controls-card';

const REM_REGEX = /^([\d.]+)rem$/;
const EM_REGEX = /^(-?[\d.]+)em$/;

function parseRem(value: string, fallback: number): number {
  const match = value.match(REM_REGEX);
  if (!match) return fallback;
  const n = Number.parseFloat(match[1]!);
  return Number.isFinite(n) ? n : fallback;
}

function parseEm(value: string, fallback: number): number {
  const match = value.match(EM_REGEX);
  if (!match) return fallback;
  const n = Number.parseFloat(match[1]!);
  return Number.isFinite(n) ? n : fallback;
}

export function OtherControlsPanel({
  lightVars,
  setVar,
  resetVar,
  userToggleable,
  setUserToggleable,
}: {
  lightVars: Partial<Record<ShadcnVarName, string>>;
  /** Wider than ShadcnVarName so the shadow card can clear paste-imported scale entries. */
  setVar: (name: AcceptedVarName, value: string) => void;
  resetVar: (name: AcceptedVarName) => void;
  /** When true, the public site emits both modes' CSS and lets visitors toggle. See update_05.md. */
  userToggleable: boolean;
  setUserToggleable: (next: boolean) => void;
}) {
  // Radius is mode-shared; reading from light is fine.
  const defaultRadius = parseRem(SHADCN_DEFAULTS.light.radius, 0.625);
  const currentRadius = parseRem(lightVars.radius ?? '', defaultRadius);
  const isOverridden = (lightVars.radius ?? '').length > 0;

  const defaultSpacing = parseRem(SHADCN_DEFAULTS.light.spacing, 0.25);
  const currentSpacing = parseRem(lightVars.spacing ?? '', defaultSpacing);
  const isSpacingOverridden = (lightVars.spacing ?? '').length > 0;

  const defaultTracking = parseEm(SHADCN_DEFAULTS.light['tracking-normal'], 0);
  const currentTracking = parseEm(
    lightVars['tracking-normal'] ?? '',
    defaultTracking,
  );
  const isTrackingOverridden = (lightVars['tracking-normal'] ?? '').length > 0;

  return (
    <div className="space-y-6 px-1 pt-2">
      <section className="space-y-2" aria-labelledby="radius-label">
        <div className="flex items-center justify-between gap-2">
          <Label id="radius-label" className="text-xs font-medium">
            Radius
          </Label>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
              {currentRadius.toFixed(3)} rem
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => resetVar('radius')}
              disabled={!isOverridden}
              title={isOverridden ? 'Reset radius' : 'No override set'}
              className={cn(!isOverridden && 'opacity-30')}
            >
              <RotateCcw className="size-3.5" />
              <span className="sr-only">Reset radius</span>
            </Button>
          </div>
        </div>
        <Slider
          aria-labelledby="radius-label"
          min={0}
          max={2}
          step={0.025}
          value={[currentRadius]}
          onValueChange={(v) => {
            const next = v[0] ?? defaultRadius;
            setVar('radius', `${next.toFixed(3)}rem`);
          }}
        />
        <p className="text-muted-foreground text-[11px]">
          Shared across light + dark modes. Affects all shadcn primitives
          via <code className="font-mono">--radius</code>.
        </p>
      </section>

      <section className="space-y-2" aria-labelledby="spacing-label">
        <div className="flex items-center justify-between gap-2">
          <Label id="spacing-label" className="text-xs font-medium">
            Spacing
          </Label>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
              {currentSpacing.toFixed(3)} rem
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => resetVar('spacing')}
              disabled={!isSpacingOverridden}
              title={isSpacingOverridden ? 'Reset spacing' : 'No override set'}
              className={cn(!isSpacingOverridden && 'opacity-30')}
            >
              <RotateCcw className="size-3.5" />
              <span className="sr-only">Reset spacing</span>
            </Button>
          </div>
        </div>
        <Slider
          aria-labelledby="spacing-label"
          min={0.125}
          max={0.5}
          step={0.025}
          value={[currentSpacing]}
          onValueChange={(v) => {
            const next = v[0] ?? defaultSpacing;
            setVar('spacing', `${next.toFixed(3)}rem`);
          }}
        />
        <p className="text-muted-foreground text-[11px]">
          Tailwind v4 base unit. Scales every <code className="font-mono">p-*</code> /{' '}
          <code className="font-mono">m-*</code> / <code className="font-mono">gap-*</code>{' '}
          utility.
        </p>
      </section>

      <section className="space-y-2" aria-labelledby="tracking-label">
        <div className="flex items-center justify-between gap-2">
          <Label id="tracking-label" className="text-xs font-medium">
            Letter spacing
          </Label>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
              {currentTracking >= 0 ? '+' : ''}
              {currentTracking.toFixed(3)} em
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => resetVar('tracking-normal')}
              disabled={!isTrackingOverridden}
              title={
                isTrackingOverridden ? 'Reset letter spacing' : 'No override set'
              }
              className={cn(!isTrackingOverridden && 'opacity-30')}
            >
              <RotateCcw className="size-3.5" />
              <span className="sr-only">Reset letter spacing</span>
            </Button>
          </div>
        </div>
        <Slider
          aria-labelledby="tracking-label"
          min={-0.05}
          max={0.1}
          step={0.005}
          value={[currentTracking]}
          onValueChange={(v) => {
            const next = v[0] ?? defaultTracking;
            setVar('tracking-normal', `${next.toFixed(3)}em`);
          }}
        />
        <p className="text-muted-foreground text-[11px]">
          Body letter-spacing via <code className="font-mono">--tracking-normal</code>.
          Tighter / wider variants stay at Tailwind defaults.
        </p>
      </section>

      <ShadowControlsCard
        lightVars={lightVars}
        setVar={setVar}
        resetVar={resetVar}
      />

      {/* Visitor mode toggle (slice C / update_05). When ON, the
          public layout dual-emits both modes' CSS and a toggle
          block (sub-slice 2) lets visitors flip at runtime via
          the root-mounted next-themes provider. */}
      <section className="space-y-2" aria-labelledby="user-toggleable-label">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <Label
              id="user-toggleable-label"
              htmlFor="user-toggleable-switch"
              className="text-xs font-medium"
            >
              Visitor light/dark toggle
            </Label>
            <p className="text-muted-foreground text-[11px]">
              Lets visitors flip between your light and dark themes at
              runtime. Drop the (forthcoming) toggle block onto a page to
              expose the control. When off, only the saved{' '}
              <code className="font-mono">defaultMode</code> is published.
            </p>
          </div>
          <Switch
            id="user-toggleable-switch"
            checked={userToggleable}
            onCheckedChange={setUserToggleable}
          />
        </div>
      </section>
    </div>
  );
}
