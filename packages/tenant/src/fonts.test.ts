import { describe, expect, it } from 'vitest';

import {
  buildFontStack,
  CURATED_GOOGLE_FONTS,
  CURATED_GOOGLE_FONTS_BY_CATEGORY,
  extractFontFamilies,
  findCuratedByFamily,
  googleFontsHref,
  isCuratedFamily,
  parseFontFamily,
} from './fonts';

describe('curated list', () => {
  it('has entries in every category', () => {
    expect(CURATED_GOOGLE_FONTS.length).toBeGreaterThan(10);
    expect(CURATED_GOOGLE_FONTS_BY_CATEGORY['sans-serif'].length).toBeGreaterThan(5);
    expect(CURATED_GOOGLE_FONTS_BY_CATEGORY.serif.length).toBeGreaterThan(0);
    expect(CURATED_GOOGLE_FONTS_BY_CATEGORY.display.length).toBeGreaterThan(0);
    expect(CURATED_GOOGLE_FONTS_BY_CATEGORY.monospace.length).toBeGreaterThan(0);
  });

  it('every entry has a non-empty stack starting with the family name', () => {
    for (const font of CURATED_GOOGLE_FONTS) {
      expect(font.stack.startsWith(`"${font.family}"`)).toBe(true);
      expect(font.label.length).toBeGreaterThan(0);
    }
  });

  it('isCuratedFamily / findCuratedByFamily round-trip', () => {
    expect(isCuratedFamily('Inter')).toBe(true);
    expect(isCuratedFamily('Totally Fake Font')).toBe(false);
    const inter = findCuratedByFamily('Inter');
    expect(inter?.category).toBe('sans-serif');
  });
});

describe('parseFontFamily', () => {
  it('pulls the first named family, double-quoted', () => {
    expect(parseFontFamily('"Inter", ui-sans-serif, system-ui, sans-serif')).toEqual({
      primary: 'Inter',
    });
  });

  it('pulls from single-quoted names', () => {
    expect(parseFontFamily("'Fraunces', ui-serif, Georgia, serif")).toEqual({
      primary: 'Fraunces',
    });
  });

  it('pulls from unquoted single-word names', () => {
    expect(parseFontFamily('Inter, sans-serif')).toEqual({ primary: 'Inter' });
  });

  it('skips generic-only stacks', () => {
    expect(parseFontFamily('ui-sans-serif, system-ui, sans-serif')).toEqual({
      primary: null,
    });
  });

  it('returns null for malformed / empty input', () => {
    expect(parseFontFamily('')).toEqual({ primary: null });
    expect(parseFontFamily(',,,')).toEqual({ primary: null });
    // @ts-expect-error — defensive
    expect(parseFontFamily(null)).toEqual({ primary: null });
  });

  it('picks the first non-generic when multiple non-generics are present', () => {
    expect(
      parseFontFamily('"Plus Jakarta Sans", "Inter", sans-serif'),
    ).toEqual({ primary: 'Plus Jakarta Sans' });
  });
});

describe('googleFontsHref', () => {
  it('returns null for empty input', () => {
    expect(googleFontsHref([])).toBe(null);
    expect(googleFontsHref(['', '   '])).toBe(null);
  });

  it('encodes a single family with weights + display=swap', () => {
    const url = googleFontsHref(['Inter']);
    expect(url).toBe(
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap',
    );
  });

  it('encodes a two-word family with + instead of space/%20', () => {
    const url = googleFontsHref(['Plus Jakarta Sans']);
    expect(url).toContain('family=Plus+Jakarta+Sans:wght@');
  });

  it('joins multiple families under separate family= params', () => {
    const url = googleFontsHref(['Inter', 'Fraunces']);
    expect(url).toContain('family=Inter:wght');
    expect(url).toContain('family=Fraunces:wght');
    expect(url).toContain('&display=swap');
  });

  it('dedupes within the input', () => {
    const url = googleFontsHref(['Inter', 'Inter']);
    expect(url?.match(/family=Inter/g)?.length).toBe(1);
  });

  it('caps at 5 families', () => {
    const url = googleFontsHref([
      'Inter',
      'Fraunces',
      'Geist',
      'DM Sans',
      'Outfit',
      'Onest',
    ]);
    expect(url?.match(/family=/g)?.length).toBe(5);
  });
});

describe('buildFontStack', () => {
  it('quotes the family name and emits sans-serif fallbacks', () => {
    expect(buildFontStack('Onest', 'sans-serif')).toBe(
      '"Onest", ui-sans-serif, system-ui, sans-serif',
    );
  });

  it('emits serif fallbacks', () => {
    expect(buildFontStack('Lora', 'serif')).toBe(
      '"Lora", ui-serif, Georgia, serif',
    );
  });

  it('emits monospace fallbacks', () => {
    expect(buildFontStack('Fira Code', 'monospace')).toBe(
      '"Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace',
    );
  });

  it('emits cursive fallback for handwriting', () => {
    expect(buildFontStack('Pacifico', 'handwriting')).toBe(
      '"Pacifico", cursive',
    );
  });

  it('falls back through system-ui for display', () => {
    expect(buildFontStack('Bungee', 'display')).toBe(
      '"Bungee", system-ui, sans-serif',
    );
  });

  it('escapes embedded quotes in the family name', () => {
    expect(buildFontStack('Weird "Font" Name', 'sans-serif')).toBe(
      '"Weird \\"Font\\" Name", ui-sans-serif, system-ui, sans-serif',
    );
  });
});

describe('extractFontFamilies', () => {
  it('returns empty for no theme / no vars / no font entries', () => {
    expect(extractFontFamilies(undefined)).toEqual([]);
    expect(extractFontFamilies(null)).toEqual([]);
    expect(extractFontFamilies({})).toEqual([]);
    expect(extractFontFamilies({ vars: {} })).toEqual([]);
    expect(
      extractFontFamilies({ vars: { light: { primary: 'oklch(0.5 0 0)' } } }),
    ).toEqual([]);
  });

  it('pulls font-sans and font-display from both schemes, deduped', () => {
    const out = extractFontFamilies({
      vars: {
        light: {
          'font-sans': '"Inter", ui-sans-serif, system-ui, sans-serif',
          'font-display': '"Fraunces", ui-serif, Georgia, serif',
        },
        dark: {
          'font-sans': '"Inter", ui-sans-serif, system-ui, sans-serif',
          'font-display': '"Playfair Display", ui-serif, Georgia, serif',
        },
      },
    });
    expect(out.sort()).toEqual(['Fraunces', 'Inter', 'Playfair Display']);
  });

  it('also pulls font-serif and font-mono from both schemes', () => {
    const out = extractFontFamilies({
      vars: {
        light: {
          'font-sans': '"Inter", ui-sans-serif, system-ui, sans-serif',
          'font-display': '"Outfit", ui-sans-serif, system-ui, sans-serif',
          'font-serif': '"Lora", ui-serif, Georgia, serif',
          'font-mono':
            '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
        },
        dark: {
          'font-sans': '"Inter", ui-sans-serif, system-ui, sans-serif',
        },
      },
    });
    expect(out.sort()).toEqual([
      'Inter',
      'JetBrains Mono',
      'Lora',
      'Outfit',
    ]);
  });

  it('ignores generic-only stacks', () => {
    expect(
      extractFontFamilies({
        vars: { light: { 'font-sans': 'sans-serif' } },
      }),
    ).toEqual([]);
  });
});
