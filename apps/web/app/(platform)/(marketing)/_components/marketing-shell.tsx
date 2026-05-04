'use client';

import * as React from 'react';

const STORAGE_KEY = 'mfm-marketing-theme';

type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggle: () => void;
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null);

export function useMarketingTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useMarketingTheme must be used inside <MarketingShell>');
  }
  return ctx;
}

/**
 * Wraps the marketing surface in `.marketing-root` so the scoped CSS in
 * marketing.css applies to everything inside. Holds the light/dark theme
 * state and persists it to localStorage. The data attribute is on the
 * shell div (not <html>) so the rest of the platform's theme is untouched.
 */
export function MarketingShell({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = React.useState<Theme>('light');

  React.useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === 'dark' || stored === 'light') {
        setTheme(stored);
      }
    } catch {
      // localStorage unavailable; ignore.
    }
  }, []);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // localStorage unavailable; ignore.
    }
  }, [theme]);

  /**
   * Mirror `data-mfm-theme` onto `<html>` while marketing pages are
   * mounted. The View Transitions API pseudo-elements
   * (`::view-transition-old(root)` / `::view-transition-new(root)`)
   * live on the document root, so selectors that drive their
   * animations have to match `<html>`, not a nested div. Cleared on
   * unmount so dashboard / tenant routes never see the attribute.
   */
  React.useEffect(() => {
    document.documentElement.setAttribute('data-mfm-theme', theme);
    return () => {
      document.documentElement.removeAttribute('data-mfm-theme');
    };
  }, [theme]);

  const value = React.useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme,
      toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
    }),
    [theme],
  );

  return (
    <ThemeContext.Provider value={value}>
      <div className="marketing-root" data-mfm-theme={theme}>
        {children}
      </div>
    </ThemeContext.Provider>
  );
}
