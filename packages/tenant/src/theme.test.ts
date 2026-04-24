import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  SHADCN_DARK_DEFAULTS,
  SHADCN_LIGHT_DEFAULTS,
  SHADCN_VAR_NAMES,
  isShadcnVarName,
  isValidThemeValue,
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
