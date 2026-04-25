import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  ACCEPTED_EXTRA_VAR_NAMES,
  ACCEPTED_VAR_NAMES,
  SHADCN_DARK_DEFAULTS,
  SHADCN_LIGHT_DEFAULTS,
  SHADCN_VAR_NAMES,
  isAcceptedVarName,
  isShadcnVarName,
  isValidThemeValue,
  parseThemePreset,
  serializeThemeToCanonicalJson,
  serializeThemeToCss,
  themeUpdateInputSchema,
} from './theme';

describe('isShadcnVarName', () => {
  it('accepts canonical names', () => {
    expect(isShadcnVarName('primary')).toBe(true);
    expect(isShadcnVarName('sidebar-ring')).toBe(true);
    expect(isShadcnVarName('chart-5')).toBe(true);
  });

  it('rejects unknown names', () => {
    expect(isShadcnVarName('primary-500')).toBe(false);
    expect(isShadcnVarName('--primary')).toBe(false);
    expect(isShadcnVarName('tenant-brand')).toBe(false);
  });
});

describe('isValidThemeValue', () => {
  it('accepts oklch / rgb / hex / calc values', () => {
    expect(isValidThemeValue('oklch(0.6 0.25 30)')).toBe(true);
    expect(isValidThemeValue('rgb(255, 0, 128)')).toBe(true);
    expect(isValidThemeValue('#a1b2c3')).toBe(true);
    expect(isValidThemeValue('0.5rem')).toBe(true);
    expect(isValidThemeValue('"Inter", ui-sans-serif, system-ui, sans-serif')).toBe(true);
    expect(isValidThemeValue('oklch(1 0 0 / 10%)')).toBe(true);
  });

  it('rejects hostile characters', () => {
    expect(isValidThemeValue('red;background:url(bad)')).toBe(false);
    expect(isValidThemeValue('<script>alert(1)</script>')).toBe(false);
    expect(isValidThemeValue('oklch(1 0 0);}html{display:none')).toBe(false);
    expect(isValidThemeValue('calc(var(--foo) - 2px)@import')).toBe(false);
  });

  it('rejects empty / oversized / non-string', () => {
    expect(isValidThemeValue('')).toBe(false);
    expect(isValidThemeValue('x'.repeat(200))).toBe(false);
    // @ts-expect-error — defensive
    expect(isValidThemeValue(null)).toBe(false);
  });
});

describe('serializeThemeToCss — empty inputs', () => {
  it('returns empty string for undefined / null', () => {
    expect(serializeThemeToCss(undefined)).toBe('');
    expect(serializeThemeToCss(null)).toBe('');
  });

  it('returns empty string for empty theme / empty vars', () => {
    expect(serializeThemeToCss({})).toBe('');
    expect(serializeThemeToCss({ vars: {} })).toBe('');
    expect(serializeThemeToCss({ vars: { light: {}, dark: {} } })).toBe('');
  });
});

describe('serializeThemeToCss — mode=both-media (default)', () => {
  it('emits :root for light only when dark is absent', () => {
    const out = serializeThemeToCss({
      vars: { light: { primary: 'oklch(0.6 0.25 30)' } },
    });
    expect(out).toBe(':root{--primary:oklch(0.6 0.25 30);}');
  });

  it('wraps dark vars in @media (prefers-color-scheme:dark)', () => {
    const out = serializeThemeToCss({
      vars: {
        light: { primary: 'oklch(0.6 0.25 30)' },
        dark: { primary: 'oklch(0.3 0.15 30)' },
      },
    });
    expect(out).toBe(
      ':root{--primary:oklch(0.6 0.25 30);}@media (prefers-color-scheme:dark){:root{--primary:oklch(0.3 0.15 30);}}',
    );
  });

  it('emits only the media block when light is absent', () => {
    const out = serializeThemeToCss({
      vars: { dark: { primary: 'oklch(0.3 0.15 30)' } },
    });
    expect(out).toBe(
      '@media (prefers-color-scheme:dark){:root{--primary:oklch(0.3 0.15 30);}}',
    );
  });

  it('orders keys alphabetically for stable output', () => {
    const out = serializeThemeToCss({
      vars: {
        light: {
          radius: '1rem',
          primary: 'oklch(0.6 0.25 30)',
          background: 'oklch(1 0 0)',
        },
      },
    });
    // Alphabetical: background, primary, radius
    expect(out).toBe(
      ':root{--background:oklch(1 0 0);--primary:oklch(0.6 0.25 30);--radius:1rem;}',
    );
  });

  it('drops values that fail the regex', () => {
    const out = serializeThemeToCss({
      vars: {
        light: { primary: 'red;}html{display:none', background: 'oklch(1 0 0)' },
      },
    });
    expect(out).toBe(':root{--background:oklch(1 0 0);}');
  });
});

describe('serializeThemeToCss — alternative modes', () => {
  const theme = {
    vars: {
      light: { primary: 'oklch(0.6 0.25 30)' },
      dark: { primary: 'oklch(0.3 0.15 30)' },
    },
  };

  it('mode=light-only emits only light vars', () => {
    expect(serializeThemeToCss(theme, { mode: 'light-only' })).toBe(
      ':root{--primary:oklch(0.6 0.25 30);}',
    );
  });

  it('mode=dark-only emits only dark vars', () => {
    expect(serializeThemeToCss(theme, { mode: 'dark-only' })).toBe(
      ':root{--primary:oklch(0.3 0.15 30);}',
    );
  });

  it('mode=dark-as-root emits dark vars under the given scope with no media wrapper', () => {
    expect(
      serializeThemeToCss(theme, {
        mode: 'dark-as-root',
        scope: '[data-theme-preview]',
      }),
    ).toBe('[data-theme-preview]{--primary:oklch(0.3 0.15 30);}');
  });

  it('honours a custom scope in both-media mode', () => {
    expect(
      serializeThemeToCss(theme, { scope: '[data-theme-preview]' }),
    ).toBe(
      '[data-theme-preview]{--primary:oklch(0.6 0.25 30);}@media (prefers-color-scheme:dark){[data-theme-preview]{--primary:oklch(0.3 0.15 30);}}',
    );
  });
});

describe('themeUpdateInputSchema', () => {
  it('accepts a partial both-modes input', () => {
    const parsed = themeUpdateInputSchema.safeParse({
      vars: {
        light: { primary: 'oklch(0.6 0.25 30)' },
        dark: { background: 'oklch(0.2 0 0)' },
      },
    });
    expect(parsed.success).toBe(true);
  });

  it('accepts vars absent entirely', () => {
    expect(themeUpdateInputSchema.safeParse({}).success).toBe(true);
  });

  it('rejects unknown var names', () => {
    const parsed = themeUpdateInputSchema.safeParse({
      vars: { light: { 'not-a-var': 'red' } },
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects values with hostile characters', () => {
    const parsed = themeUpdateInputSchema.safeParse({
      vars: { light: { primary: 'red;}html{display:none' } },
    });
    expect(parsed.success).toBe(false);
  });
});

describe('serializeThemeToCanonicalJson', () => {
  it('produces a stable string ordering vars alphabetically', () => {
    const a = serializeThemeToCanonicalJson({
      vars: { light: { primary: 'oklch(0.6 0.25 30)', background: 'oklch(1 0 0)' } },
    });
    const b = serializeThemeToCanonicalJson({
      vars: { light: { background: 'oklch(1 0 0)', primary: 'oklch(0.6 0.25 30)' } },
    });
    expect(a).toBe(b);
  });
});

/* ─── drift assertions ──────────────────────────────────────────── */

const globalsCssPath = fileURLToPath(
  new URL('../../ui/src/styles/globals.css', import.meta.url),
);
const presetCssPath = fileURLToPath(
  new URL('../../../tooling/tailwind-config/preset.css', import.meta.url),
);

const globalsCss = readFileSync(globalsCssPath, 'utf8');
const presetCss = readFileSync(presetCssPath, 'utf8');

function extractRootBlock(css: string): string {
  const match = css.match(/:root\s*\{([\s\S]*?)\}/);
  return match ? match[1]! : '';
}

function extractDarkBlock(css: string): string {
  const match = css.match(/\.dark\s*\{([\s\S]*?)\}/);
  return match ? match[1]! : '';
}

function extractThemeBlock(css: string): string {
  // `@theme` blocks from the Tailwind preset
  const match = css.match(/@theme\s*\{([\s\S]*?)\}/);
  return match ? match[1]! : '';
}

function parseDeclarations(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /--([a-z0-9-]+):\s*([^;]+);/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    out[m[1]!.trim()] = m[2]!.trim();
  }
  return out;
}

/* ─── parseThemePreset ──────────────────────────────────────────── */

describe('parseThemePreset — garbage input', () => {
  it('rejects empty string with a friendly error', () => {
    const r = parseThemePreset('');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/empty/i);
  });

  it('rejects whitespace-only input', () => {
    const r = parseThemePreset('   \n\t  ');
    expect(r.ok).toBe(false);
  });

  it('rejects malformed JSON without throwing', () => {
    const r = parseThemePreset('{ "cssVars": {');
    expect(r.ok).toBe(false);
  });

  it('rejects plain text', () => {
    const r = parseThemePreset('here is a theme I like');
    expect(r.ok).toBe(false);
  });

  it('rejects JSON without cssVars or light/dark', () => {
    const r = parseThemePreset('{ "hello": "world" }');
    expect(r.ok).toBe(false);
  });
});

describe('parseThemePreset — shadcn registry JSON', () => {
  const paste = JSON.stringify({
    $schema: 'https://ui.shadcn.com/schema/registry-item.json',
    name: 'test',
    type: 'registry:theme',
    cssVars: {
      light: {
        background: 'oklch(1 0 0)',
        primary: 'oklch(0.55 0.25 260)',
        'font-sans': '"Inter", ui-sans-serif, system-ui, sans-serif',
      },
      dark: {
        background: 'oklch(0.145 0 0)',
        primary: 'oklch(0.35 0.2 260)',
      },
    },
  });

  it('parses registry format into light + dark maps', () => {
    const r = parseThemePreset(paste);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.vars.light).toEqual({
        background: 'oklch(1 0 0)',
        primary: 'oklch(0.55 0.25 260)',
        'font-sans': '"Inter", ui-sans-serif, system-ui, sans-serif',
      });
      expect(r.vars.dark).toEqual({
        background: 'oklch(0.145 0 0)',
        primary: 'oklch(0.35 0.2 260)',
      });
      expect(r.warnings).toEqual([]);
    }
  });
});

describe('parseThemePreset — bare { light, dark } JSON', () => {
  it('tolerance for the bare shape', () => {
    const r = parseThemePreset(
      JSON.stringify({
        light: { primary: 'oklch(0.55 0.25 260)' },
        dark: { primary: 'oklch(0.35 0.2 260)' },
      }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.vars.light?.primary).toBe('oklch(0.55 0.25 260)');
      expect(r.vars.dark?.primary).toBe('oklch(0.35 0.2 260)');
    }
  });

  it('accepts light-only JSON', () => {
    const r = parseThemePreset(JSON.stringify({ light: { primary: 'oklch(0.55 0.25 260)' } }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.vars.light?.primary).toBe('oklch(0.55 0.25 260)');
      expect(r.vars.dark).toBeUndefined();
    }
  });
});

describe('parseThemePreset — unknown / hostile values', () => {
  it('drops unknown var names and warns about each', () => {
    const r = parseThemePreset(
      JSON.stringify({
        cssVars: {
          light: {
            primary: 'oklch(0.55 0.25 260)',
            'not-a-real-var': 'red',
            'tenant-brand-500': 'blue',
          },
        },
      }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.vars.light).toEqual({ primary: 'oklch(0.55 0.25 260)' });
      expect(r.warnings.length).toBe(2);
      expect(r.warnings.some((w) => /not-a-real-var/.test(w))).toBe(true);
    }
  });

  it('drops values that fail the safety regex', () => {
    const r = parseThemePreset(
      JSON.stringify({
        cssVars: {
          light: {
            primary: 'red;background:url(bad)',
            background: 'oklch(1 0 0)',
          },
        },
      }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.vars.light).toEqual({ background: 'oklch(1 0 0)' });
      expect(r.warnings.some((w) => /invalid CSS value/.test(w))).toBe(true);
    }
  });

  it('strips leading `--` on keys', () => {
    const r = parseThemePreset(
      JSON.stringify({ cssVars: { light: { '--primary': 'oklch(0.5 0 0)' } } }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.vars.light?.primary).toBe('oklch(0.5 0 0)');
  });
});

describe('parseThemePreset — CSS blocks', () => {
  it('parses :root { … } alone', () => {
    const r = parseThemePreset(
      ':root { --primary: oklch(0.55 0.25 260); --radius: 0.5rem; }',
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.vars.light).toEqual({
        primary: 'oklch(0.55 0.25 260)',
        radius: '0.5rem',
      });
      expect(r.vars.dark).toBeUndefined();
    }
  });

  it('parses :root + .dark', () => {
    const r = parseThemePreset(
      `:root { --primary: oklch(0.55 0.25 260); }
       .dark { --primary: oklch(0.35 0.2 260); --background: oklch(0.145 0 0); }`,
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.vars.light?.primary).toBe('oklch(0.55 0.25 260)');
      expect(r.vars.dark?.primary).toBe('oklch(0.35 0.2 260)');
      expect(r.vars.dark?.background).toBe('oklch(0.145 0 0)');
    }
  });

  it('parses :root + @media (prefers-color-scheme: dark)', () => {
    const r = parseThemePreset(
      `:root { --primary: oklch(0.55 0.25 260); }
       @media (prefers-color-scheme: dark) {
         :root { --primary: oklch(0.35 0.2 260); }
       }`,
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.vars.light?.primary).toBe('oklch(0.55 0.25 260)');
      expect(r.vars.dark?.primary).toBe('oklch(0.35 0.2 260)');
    }
  });

  it('rejects CSS without either block', () => {
    const r = parseThemePreset('body { color: red; }');
    expect(r.ok).toBe(false);
  });

  it('handles font-family declarations with quoted names', () => {
    const r = parseThemePreset(
      `:root { --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif; }`,
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.vars.light?.['font-sans']).toBe(
        '"Inter", ui-sans-serif, system-ui, sans-serif',
      );
    }
  });
});

/* ─── drift ─────────────────────────────────────────────────────── */

describe('drift — SHADCN_VAR_NAMES vs globals.css + preset.css', () => {
  const rootDecls = parseDeclarations(extractRootBlock(globalsCss));
  const presetDecls = parseDeclarations(extractThemeBlock(presetCss));
  const allDefined = new Set<string>([
    ...Object.keys(rootDecls),
    ...Object.keys(presetDecls),
  ]);

  for (const name of SHADCN_VAR_NAMES) {
    it(`${name} is defined in globals.css or preset.css`, () => {
      expect(allDefined.has(name)).toBe(true);
    });
  }
});

describe('drift — SHADCN_LIGHT_DEFAULTS matches globals.css :root', () => {
  const rootDecls = parseDeclarations(extractRootBlock(globalsCss));
  const presetDecls = parseDeclarations(extractThemeBlock(presetCss));

  for (const name of SHADCN_VAR_NAMES) {
    const expected = rootDecls[name] ?? presetDecls[name];
    if (expected === undefined) continue;
    it(`${name} light default matches CSS source`, () => {
      expect(SHADCN_LIGHT_DEFAULTS[name]).toBe(expected);
    });
  }
});

describe('drift — SHADCN_DARK_DEFAULTS matches globals.css .dark', () => {
  const darkDecls = parseDeclarations(extractDarkBlock(globalsCss));
  const rootDecls = parseDeclarations(extractRootBlock(globalsCss));
  const presetDecls = parseDeclarations(extractThemeBlock(presetCss));

  for (const name of SHADCN_VAR_NAMES) {
    // Dark overrides only exist for colour / surface vars.
    // Fall back to the :root default (which applies in dark too)
    // then the preset (fonts, radius).
    const expected =
      darkDecls[name] ?? rootDecls[name] ?? presetDecls[name];
    if (expected === undefined) continue;
    it(`${name} dark default matches CSS source`, () => {
      expect(SHADCN_DARK_DEFAULTS[name]).toBe(expected);
    });
  }
});

/* ─── ACCEPTED_VAR_NAMES (curated + tweakcn extras) ─────────────── */

describe('isAcceptedVarName', () => {
  it('accepts every curated name', () => {
    for (const name of SHADCN_VAR_NAMES) {
      expect(isAcceptedVarName(name)).toBe(true);
    }
  });

  it('accepts the tweakcn extras', () => {
    expect(isAcceptedVarName('font-serif')).toBe(true);
    expect(isAcceptedVarName('font-mono')).toBe(true);
    expect(isAcceptedVarName('shadow-2xs')).toBe(true);
    expect(isAcceptedVarName('shadow-2xl')).toBe(true);
    expect(isAcceptedVarName('shadow')).toBe(true);
    expect(isAcceptedVarName('shadow-color')).toBe(true);
    expect(isAcceptedVarName('shadow-x')).toBe(true);
    expect(isAcceptedVarName('tracking-normal')).toBe(true);
    expect(isAcceptedVarName('tracking-widest')).toBe(true);
    expect(isAcceptedVarName('spacing')).toBe(true);
  });

  it('rejects names outside curated + extras', () => {
    expect(isAcceptedVarName('not-a-real-var')).toBe(false);
    expect(isAcceptedVarName('font-handwriting')).toBe(false);
    expect(isAcceptedVarName('shadow-3xl')).toBe(false);
    expect(isAcceptedVarName('--primary')).toBe(false);
  });

  it('curated set is a subset of accepted set', () => {
    const accepted = new Set<string>(ACCEPTED_VAR_NAMES);
    for (const name of SHADCN_VAR_NAMES) {
      expect(accepted.has(name)).toBe(true);
    }
  });

  it('extras are disjoint from curated', () => {
    const curated = new Set<string>(SHADCN_VAR_NAMES);
    for (const extra of ACCEPTED_EXTRA_VAR_NAMES) {
      expect(curated.has(extra)).toBe(false);
    }
  });
});

/* ─── parseThemePreset — tweakcn fixture (lossless paste) ───────── */

describe('parseThemePreset — tweakcn fixture', () => {
  const fixturePath = fileURLToPath(
    new URL(
      '../../../scratchpads/theme-editor/fixtures/tweakcn-paste.css',
      import.meta.url,
    ),
  );
  const fixture = readFileSync(fixturePath, 'utf8');
  const result = parseThemePreset(fixture);

  it('parses successfully', () => {
    expect(result.ok).toBe(true);
  });

  it('emits zero warnings (every var lands in storage)', () => {
    if (!result.ok) throw new Error('parser failed');
    expect(result.warnings).toEqual([]);
  });

  it('captures both light and dark schemes', () => {
    if (!result.ok) throw new Error('parser failed');
    expect(result.vars.light).toBeDefined();
    expect(result.vars.dark).toBeDefined();
  });

  it('preserves curated colour vars under both schemes', () => {
    if (!result.ok) throw new Error('parser failed');
    expect(result.vars.light?.primary).toBe('oklch(0.6657 0.1050 118.9078)');
    expect(result.vars.dark?.primary).toBe('oklch(0.6762 0.0567 132.4479)');
    expect(result.vars.light?.background).toBe('oklch(0.8798 0.0534 91.7893)');
    expect(result.vars.dark?.background).toBe('oklch(0.3303 0.0214 88.0737)');
  });

  it('preserves font extras (font-serif, font-mono) under both schemes', () => {
    if (!result.ok) throw new Error('parser failed');
    expect(result.vars.light?.['font-serif']).toBe('Source Serif 4, serif');
    expect(result.vars.dark?.['font-serif']).toBe('Source Serif 4, serif');
    expect(result.vars.light?.['font-mono']).toBe('JetBrains Mono, monospace');
    expect(result.vars.dark?.['font-mono']).toBe('JetBrains Mono, monospace');
  });

  it('preserves shadow scale under both schemes', () => {
    if (!result.ok) throw new Error('parser failed');
    for (const scheme of ['light', 'dark'] as const) {
      const map = result.vars[scheme];
      expect(map?.['shadow-2xs']).toBeDefined();
      expect(map?.['shadow-xs']).toBeDefined();
      expect(map?.['shadow-sm']).toBeDefined();
      expect(map?.['shadow']).toBeDefined();
      expect(map?.['shadow-md']).toBeDefined();
      expect(map?.['shadow-lg']).toBeDefined();
      expect(map?.['shadow-xl']).toBeDefined();
      expect(map?.['shadow-2xl']).toBeDefined();
    }
  });

  it('preserves shadow sub-component vars', () => {
    if (!result.ok) throw new Error('parser failed');
    expect(result.vars.light?.['shadow-x']).toBe('3px');
    expect(result.vars.light?.['shadow-y']).toBe('3px');
    expect(result.vars.light?.['shadow-blur']).toBe('2px');
    expect(result.vars.light?.['shadow-spread']).toBe('0px');
    expect(result.vars.light?.['shadow-opacity']).toBe('0.15');
    expect(result.vars.light?.['shadow-color']).toBe('hsl(88 22% 35% / 0.15)');
  });

  it('preserves tracking and spacing in light (only block they appear in)', () => {
    if (!result.ok) throw new Error('parser failed');
    expect(result.vars.light?.['tracking-normal']).toBe('0em');
    expect(result.vars.light?.spacing).toBe('0.25rem');
  });

  it('every parsed var serialises into the emitted CSS', () => {
    if (!result.ok) throw new Error('parser failed');
    const css = serializeThemeToCss({ vars: result.vars });
    // Spot-check a few extras to confirm they survived the
    // serialiser's whatever's-stored walk.
    expect(css).toContain('--shadow-2xl:');
    expect(css).toContain('--font-serif:');
    expect(css).toContain('--tracking-normal:');
    expect(css).toContain('--spacing:');
  });
});

/* ─── soft drift — accepted extras vs CSS-declared tokens ───────── */

describe('drift — accepted extras vs CSS-declared tokens', () => {
  // Pull every name declared anywhere in the canonical CSS sources:
  // globals.css's :root block, .dark block, and @theme inline block,
  // plus the Tailwind preset's @theme block. An extra is considered
  // "rendered" if it appears in any of these — which means
  // shadcn primitives can read it via Tailwind v4's `@theme inline`
  // mapping or via the `:root` cascade.
  function extractAllThemeBlocks(css: string): string {
    // `extractThemeBlock` only returns the FIRST @theme block; for
    // globals.css we want both `@theme` and `@theme inline` if
    // present. Use a non-greedy global match.
    const matches = css.matchAll(/@theme(?:\s+inline)?\s*\{([\s\S]*?)\}/g);
    return Array.from(matches, (m) => m[1] ?? '').join('\n');
  }

  const renderedNames = new Set<string>([
    ...Object.keys(parseDeclarations(extractRootBlock(globalsCss))),
    ...Object.keys(parseDeclarations(extractDarkBlock(globalsCss))),
    ...Object.keys(parseDeclarations(extractAllThemeBlocks(globalsCss))),
    ...Object.keys(parseDeclarations(extractThemeBlock(presetCss))),
  ]);

  // Every accepted-extra that's NOT in any rendered block is
  // "storage-only" — losslessly round-tripped through `tenants.theme`
  // but not yet consumed by any shadcn primitive. Tracked here as
  // a known list so a future slice extending `globals.css`
  // `@theme inline` (e.g. wiring `--shadow-2xs` into shadcn shadow
  // utilities) reduces the list visibly. New accepted-extras must
  // either ship rendering wiring at the same time OR be added here.
  const expectedStorageOnly = [
    'font-serif',
    'font-mono',
    'tracking-tighter',
    'tracking-tight',
    'tracking-normal',
    'tracking-wide',
    'tracking-wider',
    'tracking-widest',
    'spacing',
    'shadow-x',
    'shadow-y',
    'shadow-blur',
    'shadow-spread',
    'shadow-opacity',
    'shadow-color',
    'shadow-2xs',
    'shadow-xs',
    'shadow-sm',
    'shadow',
    'shadow-md',
    'shadow-lg',
    'shadow-xl',
    'shadow-2xl',
  ].sort();

  it('storage-only extras match the documented gap', () => {
    const storageOnly = ACCEPTED_EXTRA_VAR_NAMES.filter(
      (name) => !renderedNames.has(name),
    ).sort();
    expect(storageOnly).toEqual(expectedStorageOnly);
  });

  it('every accepted-extra is in ACCEPTED_VAR_NAMES', () => {
    const accepted = new Set<string>(ACCEPTED_VAR_NAMES);
    for (const extra of ACCEPTED_EXTRA_VAR_NAMES) {
      expect(accepted.has(extra)).toBe(true);
    }
  });
});
