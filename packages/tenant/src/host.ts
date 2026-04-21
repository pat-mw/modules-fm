import { RESERVED_SUBDOMAINS, SLUG_REGEX } from './reserved';

/**
 * Result of `parseHost`. Dev / preview hosts are normalised to their
 * canonical production shape so downstream code (middleware, DB lookup,
 * unstable_cache tags) only ever sees two cases.
 *
 * - `root`   — serve the platform (marketing, login, dashboard, admin).
 * - `tenant` — serve a microsite; `host` is the canonical host to feed
 *              into `resolveTenant`.
 */
export type ParsedHost =
  | { kind: 'root' }
  | { kind: 'tenant'; host: string };

/**
 * Edge-safe host parser. Zero dependencies beyond `reserved.ts` — no DB,
 * no Node built-ins, no React — so it imports cleanly into
 * `apps/web/middleware.ts` under the Edge runtime.
 *
 * Normalises five input shapes to two outputs:
 *
 * | Input                              | Output                                       |
 * |------------------------------------|----------------------------------------------|
 * | `modules.fm`, `www.modules.fm`     | `{ kind: 'root' }`                           |
 * | reserved sub (`www`, `app`, …)     | `{ kind: 'root' }`                           |
 * | `artist1.modules.fm`               | `{ kind: 'tenant', host: 'artist1.modules.fm' }` |
 * | `artist1.localhost`                | `{ kind: 'tenant', host: 'artist1.<root>' }` |
 * | `artist1---branch.vercel.app`      | `{ kind: 'tenant', host: 'artist1.<root>' }` |
 * | `artist1.com`                      | `{ kind: 'tenant', host: 'artist1.com' }`    |
 *
 * Anything that doesn't parse as a valid slug on a known platform suffix
 * (localhost, modules.fm, *.vercel.app) is treated as a **custom domain**
 * and passed through verbatim for the DB-backed resolver to validate.
 *
 * `rootDomain` is injected rather than read from env so the function
 * stays pure — easier to unit-test, and the Edge bundle doesn't pull in
 * the env loader.
 */
export function parseHost(hostname: string, rootDomain: string): ParsedHost {
  // Strip any port suffix defensively (the middleware does it too, but
  // callers elsewhere may not).
  const host = hostname.split(':')[0]?.toLowerCase() ?? '';
  if (!host) return { kind: 'root' };

  // ── Root domain, bare or with `www` ──────────────────────────────────
  if (host === rootDomain || host === `www.${rootDomain}`) {
    return { kind: 'root' };
  }

  // ── Subdomain of the platform root (production case) ─────────────────
  if (host.endsWith(`.${rootDomain}`)) {
    const sub = host.slice(0, host.length - rootDomain.length - 1);
    return classifySubdomain(sub, rootDomain);
  }

  // ── Localhost (dev) — `<slug>.localhost` or bare `localhost` ─────────
  if (host === 'localhost') return { kind: 'root' };
  if (host.endsWith('.localhost')) {
    const sub = host.slice(0, host.length - '.localhost'.length);
    return classifySubdomain(sub, rootDomain);
  }

  // ── Loopback addresses ───────────────────────────────────────────────
  // `127.0.0.1` and `::1` are dev-only loopback hosts — they can never be
  // tenant identifiers, so treat them as the root domain. Without this,
  // `curl 127.0.0.1:3000` (or any tool that bypasses /etc/hosts) would
  // get rewritten to `/s/127.0.0.1/...`, which 404s and looks like the
  // platform is broken.
  if (host === '127.0.0.1' || host === '::1' || host === '[::1]') {
    return { kind: 'root' };
  }

  // ── Vercel preview — `<slug>---<branch>.vercel.app` ──────────────────
  // We only peel `<slug>` off; the `---<branch>` suffix varies per deploy
  // and is discarded because the canonical host is the production one.
  if (host.endsWith('.vercel.app')) {
    const labels = host.split('.');
    const leftmost = labels[0] ?? '';
    const slug = leftmost.split('---')[0] ?? '';
    return classifySubdomain(slug, rootDomain);
  }

  // ── Fallthrough: custom domain ───────────────────────────────────────
  // Pass through verbatim. `resolveTenant` will try to match against
  // `custom_domains.domain` and return null if nothing active is bound.
  return { kind: 'tenant', host };
}

/**
 * Internal helper: given a subdomain label (already separated from the
 * platform suffix), decide whether it's a valid tenant slug or a
 * reserved/malformed value that should fall back to the root domain.
 * On success returns the *canonical* tenant host (`<slug>.<rootDomain>`).
 */
function classifySubdomain(sub: string, rootDomain: string): ParsedHost {
  if (!sub) return { kind: 'root' };
  if (RESERVED_SUBDOMAINS.has(sub)) return { kind: 'root' };
  if (!SLUG_REGEX.test(sub)) return { kind: 'root' };
  if (sub.length < 2 || sub.length > 32) return { kind: 'root' };
  return { kind: 'tenant', host: `${sub}.${rootDomain}` };
}
