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
 * Suffixes treated as **dev tunnels** (Tailscale Serve, Cloudflare,
 * ngrok). Requests landing on these hosts have no real tenant binding
 * — they exist so a developer can preview the app from another device.
 * When `tunnelTenantSlug` is supplied, every tunnel host parses as that
 * one tenant; otherwise tunnel hosts fall through to the custom-domain
 * resolver and 404 (the prior behaviour).
 *
 * Public so callers (script, tests) can validate that a host they
 * generated is in fact recognised.
 */
export const DEV_TUNNEL_HOST_SUFFIXES = [
  '.ts.net',           // Tailscale Serve / Funnel
  '.trycloudflare.com', // Cloudflare quick tunnels
  '.ngrok-free.app',   // ngrok free tier
  '.ngrok.app',        // ngrok paid
  '.ngrok.io',         // legacy ngrok
] as const;

export function isDevTunnelHost(host: string): boolean {
  return DEV_TUNNEL_HOST_SUFFIXES.some((s) => host.endsWith(s));
}

/**
 * Optional config for `parseHost` beyond the bare root-domain mapping.
 *
 * - `tunnelTenantSlug` — when set, hosts on a known tunnel suffix
 *   (Tailscale, Cloudflare, ngrok) parse as that tenant. Lets a
 *   developer preview a tenant microsite from their phone over the
 *   tailnet without having a real custom-domain row in the DB.
 *   Should be unset in production — the env loader gates this.
 */
export type ParseHostConfig = {
  tunnelTenantSlug?: string | null;
};

/**
 * Edge-safe host parser. Zero dependencies beyond `reserved.ts` — no DB,
 * no Node built-ins, no React — so it imports cleanly into
 * `apps/web/middleware.ts` under the Edge runtime.
 *
 * Normalises six input shapes to two outputs:
 *
 * | Input                              | Output                                       |
 * |------------------------------------|----------------------------------------------|
 * | `modules.fm`, `www.modules.fm`     | `{ kind: 'root' }`                           |
 * | reserved sub (`www`, `app`, …)     | `{ kind: 'root' }`                           |
 * | `artist1.modules.fm`               | `{ kind: 'tenant', host: 'artist1.modules.fm' }` |
 * | `artist1.localhost`                | `{ kind: 'tenant', host: 'artist1.<root>' }` |
 * | `artist1---branch.vercel.app`      | `{ kind: 'tenant', host: 'artist1.<root>' }` |
 * | `pat.tailfdf1e6.ts.net` (+ slug)   | `{ kind: 'tenant', host: '<slug>.<root>' }`  |
 * | `artist1.com`                      | `{ kind: 'tenant', host: 'artist1.com' }`    |
 *
 * Anything that doesn't parse as a valid slug on a known platform suffix
 * (localhost, modules.fm, *.vercel.app, dev-tunnel suffixes) is treated
 * as a **custom domain** and passed through verbatim for the DB-backed
 * resolver to validate.
 *
 * `rootDomain` and `config` are injected rather than read from env so
 * the function stays pure — easier to unit-test, and the Edge bundle
 * doesn't pull in the env loader.
 */
export function parseHost(
  hostname: string,
  rootDomain: string,
  config?: ParseHostConfig,
): ParsedHost {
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

  // ── Dev tunnel (Tailscale Serve / Cloudflare / ngrok) ────────────────
  // Hosts on a recognised tunnel suffix have no canonical tenant — they
  // exist so a developer can preview the app from another device.
  //
  // Default: behave as ROOT — `/`, `/dashboard`, `/login`, `/signup`,
  // and the rest of the platform shell all work over the tunnel just
  // like `localhost:3000`. Without this branch, tunnel hosts would
  // fall through to the custom-domain resolver and 404 (no real
  // `custom_domains` row matches a `*.ts.net` host).
  //
  // Override: when the caller passes a `tunnelTenantSlug` (typically
  // resolved from a `?_tenant=<slug>` query + sticky cookie), the
  // tunnel host parses as that one tenant for the request — lets
  // a developer preview a tenant microsite without wiring a real
  // custom-domain row.
  if (isDevTunnelHost(host)) {
    if (config?.tunnelTenantSlug) {
      return classifySubdomain(config.tunnelTenantSlug, rootDomain);
    }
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

/**
 * Build a tenant's public-facing canonical URL — useful for places
 * that render a copy-able URL away from the tenant host (e.g. the
 * dashboard's share-link manager runs at the platform host but
 * needs to display `https://<tenant-host>/share/<id>`).
 *
 * Resolution order:
 *   1. `primaryDomain` if set (custom domain, e.g. `artist.com`).
 *   2. Otherwise `<slug>.<rootDomain>`.
 *
 * Edge-safe: pure function, no env reads. Caller passes `rootDomain`
 * (typically `clientEnv.NEXT_PUBLIC_ROOT_DOMAIN`).
 *
 * Production hosts only — dev-tunnel callers should detect their
 * runtime host themselves and substitute (the tunnel-tenant
 * `?_tenant=<slug>` flow doesn't fit this canonical shape).
 */
export function getTenantPublicUrl(
  tenant: { slug: string; primaryDomain: string | null },
  rootDomain: string,
): string {
  if (tenant.primaryDomain) return `https://${tenant.primaryDomain}`;
  return `https://${tenant.slug}.${rootDomain}`;
}
