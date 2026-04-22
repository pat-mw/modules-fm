/**
 * Subdomains that must never be assigned to a tenant. Includes marketing
 * / platform routes (`www`, `app`), internal infrastructure (`api`, `cdn`,
 * `cdn-cgi`, `static`, `assets`), admin/auth surfaces (`admin`, `dashboard`,
 * `auth`, `mail`), and content areas served from the root domain (`blog`,
 * `docs`, `help`, `status`, `go`).
 *
 * The slug-validation regex lives alongside — consumers use both: the
 * regex to bound character set and length, this set to block the handful
 * of otherwise-valid strings we want to reserve.
 *
 * Architecture spec: `apps/docs/content/docs/architecture.mdx` §3 ("Reserved subdomains").
 */
export const RESERVED_SUBDOMAINS: ReadonlySet<string> = new Set([
  'www',
  'app',
  'api',
  'admin',
  'dashboard',
  'auth',
  'mail',
  'static',
  'assets',
  'cdn',
  'cdn-cgi',
  'help',
  'status',
  'blog',
  'docs',
  'go',
]);

/**
 * Tenant-slug shape. 2–32 chars, lowercase alphanumerics plus hyphens,
 * no leading/trailing hyphen, no underscores. Used at write time; the
 * host parser enforces the same shape at read time so a malformed host
 * never gets far enough to hit the DB.
 *
 * Architecture spec: `apps/docs/content/docs/architecture.mdx` §13.
 */
export const SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

/**
 * Returns `true` if `slug` is a legal tenant identifier — matches the
 * shape regex AND isn't in the reserved set. Use at signup / rename
 * time. The RSC-path rendering code assumes this has already been
 * enforced upstream; it treats reserved shapes as non-tenant
 * (root-domain) hosts at parse time rather than erroring.
 */
export function isValidTenantSlug(slug: string): boolean {
  if (slug.length < 2 || slug.length > 32) return false;
  if (!SLUG_REGEX.test(slug)) return false;
  if (RESERVED_SUBDOMAINS.has(slug)) return false;
  return true;
}
