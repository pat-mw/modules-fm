import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

import { clientEnv } from '@modules-fm/env/client';
import { isDevTunnelHost, parseHost } from '@modules-fm/tenant/host';

/**
 * Per-request query param + sticky cookie that opt a dev-tunnel host
 * (Tailscale / Cloudflare / ngrok) into tenant-microsite preview.
 *
 *   `https://tunnel/`                       → root (default — dashboard / login work)
 *   `https://tunnel/?_tenant=demo`          → set cookie, render `demo` microsite
 *   `https://tunnel/about`  (cookie set)    → render demo's `/about`
 *   `https://tunnel/?_tenant=`              → clear cookie, back to root
 *
 * The cookie is dev-only and scoped to the tunnel host. Production
 * hosts ignore both query and cookie because `parseHost` only honours
 * `tunnelTenantSlug` for hosts on a recognised tunnel suffix.
 */
const DEV_TUNNEL_TENANT_QUERY = '_tenant';
const DEV_TUNNEL_TENANT_COOKIE = '_tunnel_tenant';

/**
 * Edge middleware. Does three things, in order:
 *
 *   1. Parse the host. `parseHost` is edge-safe (no DB) and normalises
 *      every dev/preview/prod shape to either `root` or
 *      `{ kind: 'tenant', host }`.
 *
 *   2. Tenant hosts:
 *      - Block platform-only paths (`/dashboard`, `/admin`, `/login`,
 *        `/signup`, `/reset-password`, `/auth`) by redirecting to `/`
 *        on the SAME host. The user lands on the tenant home page
 *        rather than being yanked to the platform — matches the
 *        Vercel platforms reference (`vercel/platforms/middleware.ts`).
 *      - Rewrite everything else to `/s/<host><path>` so the
 *        `s/[host]/...` route group serves the microsite.
 *
 *   3. Root hosts: refresh Supabase auth cookies via the
 *      `@supabase/ssr` updateSession pattern. Without this, cookies
 *      set by server actions would expire client-side between RSC
 *      reads. We only run the refresh on root hosts — tenant
 *      microsites are fully public and never read auth state.
 *
 * Why redirect to `/` on the same host (not to `NEXT_PUBLIC_APP_URL`):
 * `NextResponse.redirect(new URL('/dashboard', NEXT_PUBLIC_APP_URL))`
 * works in production (different origins) but breaks in dev — Next's
 * dev server compares the redirect target's origin against
 * `req.nextUrl.origin` (which canonicalises to `NEXT_PUBLIC_APP_URL`,
 * NOT the request's actual `Host` header) and strips matching origins
 * to a relative `Location`. A relative path sent back to a tenant host
 * (`demo.localhost:3000`) re-resolves against the tenant origin and
 * loops. Using `request.url` as the URL base sidesteps the issue
 * because the redirect target is intentionally same-origin (back to
 * the tenant home).
 *
 * Env reads go through `@modules-fm/env/client` so middleware sees the
 * same typed shape as RSCs and server actions.
 */

const PLATFORM_ONLY_PATH_PREFIXES = [
  '/dashboard',
  '/admin',
  '/login',
  '/signup',
  '/reset-password',
  '/auth', // /auth/callback + /auth/reset-password/confirm belong on the root
];

export const config = {
  // Skip Next internals, static assets, and `/api/*`. The negative lookahead
  // excludes anything with a file extension (favicon.ico, robots.txt,
  // sitemap.xml, *.svg/png/css/js chunks) so the middleware never runs on
  // static files. `api/` is excluded so oRPC + module webhooks always reach
  // their handlers without being host-rewritten — the API surface is one
  // shared mount regardless of which host the request came in on.
  matcher: [
    '/((?!api/|_next/|_static/|_vercel|favicon\\.ico|robots\\.txt|sitemap\\.xml|[\\w-]+\\.\\w+).*)',
  ],
};

export async function middleware(req: NextRequest) {
  const hostname = (req.headers.get('host') ?? '').split(':')[0] ?? '';
  const isTunnel = isDevTunnelHost(hostname);

  // Dev-tunnel tenant resolution. Priority on tunnel hosts:
  //   1. `?_tenant=<slug>` query param — per-request override. Set by
  //      `dev-mobile.sh --tenant <slug>` so a phone scan lands on the
  //      chosen tenant immediately. Empty value (`?_tenant=`) clears
  //      the cookie and reverts to root.
  //   2. `_tunnel_tenant` cookie — sticky persistence across nav so
  //      `<Link>` clicks inside a tenant microsite don't drop back to
  //      root.
  //   3. Otherwise → root.
  // Production hosts ignore both because `parseHost`'s tunnel branch
  // only fires on recognised tunnel suffixes.
  const tunnelQueryRaw = isTunnel
    ? req.nextUrl.searchParams.get(DEV_TUNNEL_TENANT_QUERY)
    : null;
  const tunnelCookie = isTunnel
    ? (req.cookies.get(DEV_TUNNEL_TENANT_COOKIE)?.value ?? null)
    : null;
  const tunnelTenantSlug = isTunnel
    ? (tunnelQueryRaw !== null
        ? (tunnelQueryRaw || null) // explicit `?_tenant=` clears
        : tunnelCookie)
    : null;

  const parsed = parseHost(hostname, clientEnv.NEXT_PUBLIC_ROOT_DOMAIN, {
    tunnelTenantSlug,
  });
  const { pathname } = req.nextUrl;

  // ── Tenant host handling ───────────────────────────────────────────
  let response: NextResponse;
  if (parsed.kind === 'tenant') {
    if (
      PLATFORM_ONLY_PATH_PREFIXES.some(
        (p) => pathname === p || pathname.startsWith(`${p}/`),
      )
    ) {
      response = NextResponse.redirect(new URL('/', req.url));
    } else {
      // Rewrite /foo → /s/<host>/foo. The `s/[host]` route group is
      // the microsite root; encoding the host makes custom domains
      // with dots round-trip through the URL safely.
      const url = req.nextUrl.clone();
      const rest = pathname === '/' ? '' : pathname;
      url.pathname = `/s/${encodeURIComponent(parsed.host)}${rest}`;
      response = NextResponse.rewrite(url);
    }
  } else {
    // ── Root host: refresh Supabase auth cookies ────────────────────
    response = await updateSupabaseSession(req);
  }

  // Persist or clear the tunnel-tenant cookie when the request carried
  // an explicit `?_tenant=` query. Done here so it applies to BOTH
  // root and tenant responses (the user might toggle from either).
  if (isTunnel && tunnelQueryRaw !== null) {
    if (tunnelQueryRaw) {
      response.cookies.set(DEV_TUNNEL_TENANT_COOKIE, tunnelQueryRaw, {
        path: '/',
        sameSite: 'lax',
        httpOnly: false, // cleared via JS / browser dev tools is fine
        // No domain set — defaults to current host so the cookie is
        // scoped to the exact tunnel hostname.
      });
    } else {
      response.cookies.delete(DEV_TUNNEL_TENANT_COOKIE);
    }
  }

  return response;
}

/**
 * Supabase cookie-refresh, per the `@supabase/ssr` Next.js guide. Creates
 * a per-request server client bound to both the incoming cookies and the
 * outgoing response, calls `getUser()` to trigger the refresh if the
 * access token is stale, and returns a response that carries the new
 * cookies through to the client.
 *
 * We never call `redirect()` from here — auth-gating happens in RSC
 * layouts via `requireSession` / `requireUser`. Middleware's only job is
 * to keep the cookie fresh.
 */
async function updateSupabaseSession(req: NextRequest) {
  let response = NextResponse.next({ request: req });

  const supabase = createServerClient(
    clientEnv.NEXT_PUBLIC_SUPABASE_URL,
    clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return req.cookies.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
          for (const { name, value } of cookiesToSet) {
            req.cookies.set(name, value);
          }
          response = NextResponse.next({ request: req });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // Triggers the refresh if needed; we don't use the result here.
  await supabase.auth.getUser();

  return response;
}
