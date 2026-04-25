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
import { cn } from '@modules-fm/ui/lib/utils';

import {
  SHADCN_DEFAULTS,
  type AcceptedVarName,
  type ShadcnVarName,
} from '@modules-fm/tenant/theme';

import { ShadowControlsCard } from './shadow-controls-card';

const REM_REGEX = /^([\d.]+)rem$/;

function parseRem(value: string, fallback: number): number {
  const match = value.match(REM_REGEX);
  if (!match) return fallback;
  const n = Number.parseFloat(match[1]!);
  return Number.isFinite(n) ? n : fallback;
}

export function OtherControlsPanel({
  lightVars,
  setVar,
  resetVar,
}: {
  lightVars: Partial<Record<ShadcnVarName, string>>;
  /** Wider than ShadcnVarName so the shadow card can clear paste-imported scale entries. */
  setVar: (name: AcceptedVarName, value: string) => void;
  resetVar: (name: AcceptedVarName) => void;
}) {
  // Radius is mode-shared; reading from light is fine.
  const defaultRadius = parseRem(SHADCN_DEFAULTS.light.radius, 0.625);
  const currentRadius = parseRem(lightVars.radius ?? '', defaultRadius);
  const isOverridden = (lightVars.radius ?? '').length > 0;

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

      <ShadowControlsCard
        lightVars={lightVars}
        setVar={setVar}
        resetVar={resetVar}
      />
    </div>
  );
}
