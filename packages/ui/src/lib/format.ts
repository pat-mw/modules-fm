/**
 * Date / time formatting helpers shared across modules.
 *
 * Tenants set their preferred timezone in module settings (today the
 * `shows` module ships `settings.timezone` as an IANA name). Renderers
 * pull that value off `tenant.moduleSettings.<slug>.timezone` and pass
 * it through here so dates show in the artist's intended timezone
 * regardless of the visitor's locale.
 *
 * Backed by `Intl.DateTimeFormat` — works server-side in RSC, no
 * external dep. The platform's existing `date-fns` covers richer
 * formatting needs but adds a runtime call surface; for "render a
 * date with timezone awareness" `Intl` is enough.
 */

type FormatOptions = {
  /**
   * IANA timezone name (e.g. `'Europe/London'`, `'America/New_York'`).
   * Defaults to `'UTC'` when absent — matches the shows module's
   * `defaultSettings.timezone` so missing-config and explicit-UTC
   * render identically.
   */
  timezone?: string;
  /**
   * BCP 47 locale tag (e.g. `'en-GB'`, `'en-US'`). Defaults to
   * `'en-GB'`. Day-month-year ordering matches the platform's
   * audience; switch when explicit i18n lands.
   */
  locale?: string;
};

/**
 * Format a date for show / event listings: weekday, full date, and
 * 24-hour time with the timezone abbreviation.
 *
 * Example:
 *   `formatShowDate(new Date(), { timezone: 'Europe/London' })`
 *   →  `'Tue, 28 April 2026 at 22:35 BST'`
 */
export function formatShowDate(
  date: Date | string,
  options: FormatOptions = {},
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '';
  const formatter = new Intl.DateTimeFormat(options.locale ?? 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: options.timezone ?? 'UTC',
    timeZoneName: 'short',
  });
  return formatter.format(d);
}

/**
 * Compact variant for list rows: short month + day + 24-hour time
 * with timezone. Drops year (lists typically scope to upcoming) and
 * weekday for density.
 *
 * Example:
 *   `formatShowDateShort(new Date(), { timezone: 'Europe/London' })`
 *   →  `'28 Apr · 22:35 BST'`
 */
export function formatShowDateShort(
  date: Date | string,
  options: FormatOptions = {},
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '';
  const formatter = new Intl.DateTimeFormat(options.locale ?? 'en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: options.timezone ?? 'UTC',
    timeZoneName: 'short',
  });
  // Replace the default ", " separator between date and time with " · "
  // for visual density. `Intl.DateTimeFormat` doesn't expose a literal
  // separator override, so do it as a post-format pass.
  return formatter.format(d).replace(', ', ' · ');
}

/**
 * Format date only — no time component. Useful for date-pickers and
 * timezone-agnostic display where the wall-clock time isn't relevant.
 *
 * Example:
 *   `formatShowDateOnly(new Date(), { timezone: 'Europe/London' })`
 *   →  `'28 April 2026'`
 */
export function formatShowDateOnly(
  date: Date | string,
  options: FormatOptions = {},
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '';
  const formatter = new Intl.DateTimeFormat(options.locale ?? 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: options.timezone ?? 'UTC',
  });
  return formatter.format(d);
}
