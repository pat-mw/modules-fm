'use client';

/**
 * Shadow controls card — surfaces the 6 shadow components
 * (`--shadow-x` / `--shadow-y` / `--shadow-blur` /
 * `--shadow-spread` / `--shadow-opacity` / `--shadow-color`) as
 * sliders + a `<ColorSwatchPicker>`. Mode-shared (writes both
 * `vars.light` and `vars.dark` in one call via
 * `MODE_SHARED_VAR_SET`).
 *
 * The 8-step Tailwind v4 shadow scale (`--shadow-2xs` →
 * `--shadow-2xl`) is NOT written by this card. Instead,
 * `globals.css` declares the scale entries as `calc(...)` /
 * `color-mix(...)` templates that reference the components, so
 * any slider change cascades to all 8 utilities at the CSS
 * level — no write amplification, no derivation logic in the
 * editor.
 *
 * A live-preview strip below the controls renders all 8 scale
 * boxes so the artist sees the full ramp update as they tune.
 *
 * The mounting site is `<OtherControlsPanel>` in the Other tab
 * (alongside the radius slider).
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

import { ColorSwatchPicker } from './color-swatch-picker';

type ShadowComponentVar = Extract<
  ShadcnVarName,
  | 'shadow-x'
  | 'shadow-y'
  | 'shadow-blur'
  | 'shadow-spread'
  | 'shadow-opacity'
  | 'shadow-color'
>;

/**
 * The 8-step scale entries — `ACCEPTED_EXTRA_VAR_NAMES` rather
 * than `SHADCN_VAR_NAMES`, because tweakcn pastes ship them
 * literally and we keep them tolerant on input. Whenever the
 * artist edits a component, we clear any paste-imported values
 * so the calc() templates in globals.css take over and the
 * slider actually drives the visible scale.
 */
const SCALE_VAR_NAMES = [
  'shadow-2xs',
  'shadow-xs',
  'shadow-sm',
  'shadow',
  'shadow-md',
  'shadow-lg',
  'shadow-xl',
  'shadow-2xl',
] as const;

const PX_REGEX = /^(-?[\d.]+)px$/;

function parsePx(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const m = value.match(PX_REGEX);
  if (!m) return fallback;
  const n = Number.parseFloat(m[1]!);
  return Number.isFinite(n) ? n : fallback;
}

function parseUnitless(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : fallback;
}

const SCALE_STEPS = [
  { name: '2xs', cssVar: '--shadow-2xs' },
  { name: 'xs', cssVar: '--shadow-xs' },
  { name: 'sm', cssVar: '--shadow-sm' },
  { name: 'md', cssVar: '--shadow-md' },
  { name: 'lg', cssVar: '--shadow-lg' },
  { name: 'xl', cssVar: '--shadow-xl' },
  { name: '2xl', cssVar: '--shadow-2xl' },
] as const;

export function ShadowControlsCard({
  lightVars,
  setVar,
  resetVar,
}: {
  /** Mode-shared so reading from light is fine. */
  lightVars: Partial<Record<ShadcnVarName, string>>;
  /**
   * Wider name type than the colour / radius cards use:
   * `AcceptedVarName` rather than `ShadcnVarName`. We need to
   * be able to clear paste-imported scale entries
   * (`shadow-2xs`, …, `shadow-2xl`), which live in
   * `ACCEPTED_EXTRA_VAR_NAMES` rather than the editor-curated
   * SHADCN set. The signature is a superset, so callers
   * passing a ShadcnVarName-typed setVar still satisfy it.
   */
  setVar: (name: AcceptedVarName, value: string) => void;
  resetVar: (name: AcceptedVarName) => void;
}) {
  const defaults = SHADCN_DEFAULTS.light;

  const x = parsePx(lightVars['shadow-x'], parsePx(defaults['shadow-x'], 0));
  const y = parsePx(lightVars['shadow-y'], parsePx(defaults['shadow-y'], 1));
  const blur = parsePx(
    lightVars['shadow-blur'],
    parsePx(defaults['shadow-blur'], 3),
  );
  const spread = parsePx(
    lightVars['shadow-spread'],
    parsePx(defaults['shadow-spread'], 0),
  );
  const opacity = parseUnitless(
    lightVars['shadow-opacity'],
    parseUnitless(defaults['shadow-opacity'], 0.1),
  );
  const color = lightVars['shadow-color'] ?? '';
  const colorPlaceholder = defaults['shadow-color'];

  // Any of the 6 components overridden? Drives the global Reset
  // button's enabled state.
  const isOverridden = (
    [
      'shadow-x',
      'shadow-y',
      'shadow-blur',
      'shadow-spread',
      'shadow-opacity',
      'shadow-color',
    ] as const
  ).some((n) => (lightVars[n] ?? '').length > 0);

  /**
   * Write a component, then clear any paste-imported scale
   * entries so the calc() templates in globals.css take over
   * and the slider drives the visible scale. Without this,
   * tenants who paste-imported a tweakcn theme see their
   * slider edits silently masked by the explicit
   * `--shadow-md` etc that the paste preserved.
   */
  const writeComponent = (name: ShadowComponentVar, value: string) => {
    setVar(name, value);
    for (const scaleName of SCALE_VAR_NAMES) {
      resetVar(scaleName);
    }
  };

  const resetAll = () => {
    resetVar('shadow-x');
    resetVar('shadow-y');
    resetVar('shadow-blur');
    resetVar('shadow-spread');
    resetVar('shadow-opacity');
    resetVar('shadow-color');
    for (const scaleName of SCALE_VAR_NAMES) {
      resetVar(scaleName);
    }
  };

  return (
    <section className="space-y-4" aria-labelledby="shadow-controls">
      <div className="flex items-center justify-between gap-2">
        <Label id="shadow-controls" className="text-xs font-medium">
          Shadow
        </Label>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={resetAll}
          disabled={!isOverridden}
          title={isOverridden ? 'Reset shadow' : 'No override set'}
          className={cn(!isOverridden && 'opacity-30')}
        >
          <RotateCcw className="size-3.5" />
          <span className="sr-only">Reset shadow</span>
        </Button>
      </div>

      <ShadowSlider
        label="X offset"
        valueLabel={`${x.toFixed(0)}px`}
        min={-16}
        max={16}
        step={1}
        value={x}
        onChange={(n) => writeComponent('shadow-x', `${n}px`)}
      />
      <ShadowSlider
        label="Y offset"
        valueLabel={`${y.toFixed(0)}px`}
        min={0}
        max={32}
        step={1}
        value={y}
        onChange={(n) => writeComponent('shadow-y', `${n}px`)}
      />
      <ShadowSlider
        label="Blur"
        valueLabel={`${blur.toFixed(0)}px`}
        min={0}
        max={64}
        step={1}
        value={blur}
        onChange={(n) => writeComponent('shadow-blur', `${n}px`)}
      />
      <ShadowSlider
        label="Spread"
        valueLabel={`${spread.toFixed(0)}px`}
        min={-16}
        max={16}
        step={1}
        value={spread}
        onChange={(n) => writeComponent('shadow-spread', `${n}px`)}
      />
      <ShadowSlider
        label="Opacity"
        valueLabel={opacity.toFixed(2)}
        min={0}
        max={1}
        step={0.01}
        value={opacity}
        onChange={(n) => writeComponent('shadow-opacity', n.toFixed(2))}
      />

      <div className="flex items-center justify-between gap-2">
        <Label className="text-muted-foreground text-[11px]">Color</Label>
        <ColorSwatchPicker
          value={color}
          placeholder={colorPlaceholder}
          onChange={(next) => {
            const trimmed = next.trim();
            if (trimmed.length === 0) {
              resetVar('shadow-color');
              for (const scaleName of SCALE_VAR_NAMES) {
                resetVar(scaleName);
              }
            } else {
              writeComponent('shadow-color', trimmed);
            }
          }}
        />
      </div>

      <ShadowScalePreview />

      <p className="text-muted-foreground text-[11px]">
        Shared across light + dark modes. The 8-step Tailwind scale
        (<code className="font-mono">shadow-2xs</code>…
        <code className="font-mono">shadow-2xl</code>) derives from
        these components automatically.
      </p>
    </section>
  );
}

function ShadowSlider({
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-muted-foreground text-[11px]">{label}</Label>
        <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
          {valueLabel}
        </span>
      </div>
      <Slider
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={(v) => {
          const n = v[0];
          if (typeof n === 'number') onChange(n);
        }}
      />
    </div>
  );
}

/**
 * Live preview of the 8-step shadow scale. Each box reads its
 * own `--shadow-*` from the cascade; because globals.css
 * defines the scale as calc() templates over the components,
 * any slider tick re-renders all 8 boxes without explicit
 * coupling between this component and the slider state.
 */
function ShadowScalePreview() {
  return (
    <div className="bg-muted/40 rounded-md border p-3">
      <div className="grid grid-cols-7 gap-3">
        {SCALE_STEPS.map((step) => (
          <div
            key={step.name}
            className="flex flex-col items-center gap-1.5"
          >
            <div
              className="bg-card size-9 rounded-md"
              style={{ boxShadow: `var(${step.cssVar})` }}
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
