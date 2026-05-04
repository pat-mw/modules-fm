'use client';

import * as React from 'react';

import { Button } from '@modules-fm/ui/components/button';
import { Slider } from '@modules-fm/ui/components/slider';
import { Switch } from '@modules-fm/ui/components/switch';
import { Tabs, TabsList, TabsTrigger } from '@modules-fm/ui/components/tabs';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@modules-fm/ui/components/tooltip';

import { Badge } from './badge';

const COLORS = [
  { id: 'red', style: { background: 'hsl(var(--mfm-primary))' } },
  { id: 'blue', style: { background: 'hsl(var(--mfm-accent))' } },
  { id: 'yellow', style: { background: 'hsl(var(--mfm-yellow))' } },
  { id: 'black', style: { background: 'hsl(var(--mfm-foreground))' } },
  { id: 'paper', style: { background: 'hsl(var(--mfm-card))' } },
] as const;

type ColorId = (typeof COLORS)[number]['id'];

/**
 * The 3-pane builder demo: rail of sections, canvas with a drag in
 * progress, inspector with controls. All controls are real shadcn
 * primitives — they just don't connect to anything beyond local state.
 */
export function BuilderDemo() {
  const [activeTab, setActiveTab] = React.useState('inspector');
  const [radius, setRadius] = React.useState<number[]>([2]);
  const [weight, setWeight] = React.useState<number[]>([40]);
  const [autoSave, setAutoSave] = React.useState(true);
  const [color, setColor] = React.useState<ColorId>('blue');

  return (
    <TooltipProvider delayDuration={120}>
      <div className="builder">
        <div
          style={{
            gridColumn: '1 / -1',
            display: 'grid',
            gridTemplateColumns: 'auto 1fr auto auto',
            borderBottom: '1.5px solid hsl(var(--mfm-border))',
            alignItems: 'center',
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: 11,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
          }}
        >
          <div
            style={{
              display: 'flex',
              gap: 6,
              padding: '10px 16px',
              borderRight: '1.5px solid hsl(var(--mfm-border))',
            }}
          >
            <span style={{ width: 10, height: 10, background: 'hsl(var(--mfm-primary))' }} />
            <span style={{ width: 10, height: 10, background: 'hsl(var(--mfm-yellow))' }} />
            <span style={{ width: 10, height: 10, background: 'hsl(var(--mfm-accent))' }} />
          </div>
          <div style={{ padding: '10px 16px', color: 'hsl(var(--mfm-muted-foreground))' }}>
            novacarter.modules.fm — editing
          </div>
          <div
            style={{
              padding: '6px 12px',
              borderLeft: '1.5px solid hsl(var(--mfm-border))',
              display: 'flex',
              gap: 8,
              alignItems: 'center',
            }}
          >
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm">
                  Undo
                </Button>
              </TooltipTrigger>
              <TooltipContent>Cmd+Z</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm">
                  Redo
                </Button>
              </TooltipTrigger>
              <TooltipContent>Cmd+Shift+Z</TooltipContent>
            </Tooltip>
          </div>
          <div
            style={{
              padding: '6px 12px',
              borderLeft: '1.5px solid hsl(var(--mfm-border))',
            }}
          >
            <Button size="sm">Save · 3 changes</Button>
          </div>
        </div>

        <div className="builder-rail">
          <div className="rail-head">
            <span>Sections</span>
            <Badge variant="outline">06</Badge>
          </div>
          <div className="rail-list">
            <div className="rail-item">
              <span className="grip">⋮⋮</span>HERO
            </div>
            <div className="rail-item dragging">
              <span className="grip">⋮⋮</span>LINKS
            </div>
            <div className="rail-item target">
              <span className="grip">⋮⋮</span>TOUR
            </div>
            <div className="rail-item">
              <span className="grip">⋮⋮</span>MUSIC
            </div>
            <div className="rail-item">
              <span className="grip">⋮⋮</span>NEWSLETTER
            </div>
            <div
              className="rail-item"
              style={{ color: 'hsl(var(--mfm-muted-foreground))', borderStyle: 'dashed' }}
            >
              + ADD SECTION
            </div>
          </div>
        </div>

        <div className="builder-canvas">
          <div className="crosshair" />
          <div className="canvas-block title">
            NOVA
            <br />
            CARTER
          </div>
          <div className="canvas-block banner-red">► LISTEN ON SPOTIFY</div>
          <div className="canvas-block">▶ YOUTUBE — LIVE AT PITCHFORK</div>
          <div className="canvas-block placeholder">↓ DROP &ldquo;LINKS&rdquo; HERE</div>
          <div className="canvas-block banner-yellow">⌖ TOUR — SPRING 2026</div>
        </div>

        <div className="builder-inspector">
          <div className="rail-head" style={{ padding: '8px 8px' }}>
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList>
                <TabsTrigger value="inspector">Inspect</TabsTrigger>
                <TabsTrigger value="layers">Layers</TabsTrigger>
                <TabsTrigger value="data">Data</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          <div
            style={{
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 18,
              flex: 1,
            }}
          >
            <div>
              <div
                className="font-mono-sm"
                style={{ color: 'hsl(var(--mfm-muted-foreground))', marginBottom: 8 }}
              >
                Background
              </div>
              <div className="swatches">
                {COLORS.map((c) => (
                  <div
                    key={c.id}
                    className="swatch"
                    style={c.style}
                    data-active={color === c.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Set background to ${c.id}`}
                    onClick={() => setColor(c.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setColor(c.id);
                      }
                    }}
                  />
                ))}
              </div>
            </div>
            <div>
              <div
                className="font-mono-sm"
                style={{
                  color: 'hsl(var(--mfm-muted-foreground))',
                  marginBottom: 8,
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span>Radius</span>
                <span>{radius[0]}px</span>
              </div>
              <Slider value={radius} onValueChange={setRadius} min={0} max={24} />
            </div>
            <div>
              <div
                className="font-mono-sm"
                style={{
                  color: 'hsl(var(--mfm-muted-foreground))',
                  marginBottom: 8,
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span>Border</span>
                <span>{((weight[0] ?? 0) / 20).toFixed(1)}px</span>
              </div>
              <Slider value={weight} onValueChange={setWeight} min={0} max={100} />
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderTop: '1.5px solid hsl(var(--mfm-border) / 0.16)',
                paddingTop: 14,
              }}
            >
              <div className="font-mono-sm" style={{ color: 'hsl(var(--mfm-muted-foreground))' }}>
                Auto-save
              </div>
              <Switch
                checked={autoSave}
                onCheckedChange={setAutoSave}
                aria-label="Auto-save toggle"
              />
            </div>
            <div>
              <div
                className="font-mono-sm"
                style={{ color: 'hsl(var(--mfm-muted-foreground))', marginBottom: 8 }}
              >
                Typeface
              </div>
              <div
                style={{
                  fontFamily: 'Helvetica Neue, sans-serif',
                  fontWeight: 900,
                  fontSize: 18,
                  letterSpacing: '-0.02em',
                }}
              >
                Helvetica Neue
              </div>
              <div
                className="font-mono-sm"
                style={{
                  color: 'hsl(var(--mfm-muted-foreground))',
                  fontSize: 10,
                  marginTop: 4,
                }}
              >
                Weight 900 · Tracking −0.02EM
              </div>
            </div>
            <div style={{ marginTop: 'auto' }}>
              <Button style={{ width: '100%' }}>Apply to all →</Button>
            </div>
          </div>
        </div>

        <div
          style={{
            gridColumn: '1 / -1',
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            borderTop: '1.5px solid hsl(var(--mfm-border))',
          }}
        >
          {(
            [
              ['Page', '/links'],
              ['Sections', '06 / ∞'],
              ['Last save', 'JUST NOW'],
              ['Status', 'DRAFT'],
            ] as const
          ).map(([k, v], i) => (
            <div
              key={k}
              style={{
                padding: '14px 18px',
                borderRight: i < 3 ? '1.5px solid hsl(var(--mfm-border))' : 'none',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <span
                className="font-mono-sm"
                style={{ color: 'hsl(var(--mfm-muted-foreground))', fontSize: 10 }}
              >
                {k}
              </span>
              <span
                style={{
                  fontFamily: 'Helvetica Neue, sans-serif',
                  fontWeight: 900,
                  fontSize: 22,
                  letterSpacing: '-0.02em',
                }}
              >
                {v}
              </span>
            </div>
          ))}
        </div>
      </div>
    </TooltipProvider>
  );
}
