import type { NextConfig } from 'next';

// Parse the Supabase URL once at config time so `next/image`'s
// `remotePatterns` reflects the runtime host (local Docker stack vs
// hosted Supabase). The `tenant-assets` bucket is public-read; URL
// shape is `<host>/storage/v1/object/public/tenant-assets/<path>`.
//
// `NEXT_PUBLIC_STORAGE_TUNNEL_URL` (optional) overrides the storage
// origin when running prod-on-mobile via the Tailscale tunnel —
// see `getAssetPublicUrl` in `@modules-fm/db/storage/url`. Both
// patterns are registered so dev (loopback) and tunnel URLs both
// pass `next/image`'s allowlist.
function patternFor(url: string | undefined) {
  if (!url) return null;
  const u = new URL(url);
  return {
    protocol: u.protocol.replace(':', '') as 'http' | 'https',
    hostname: u.hostname,
    port: u.port || undefined,
    pathname: '/storage/v1/object/public/**',
  };
}
const supabasePattern = patternFor(process.env.NEXT_PUBLIC_SUPABASE_URL);
const tunnelPattern = patternFor(process.env.NEXT_PUBLIC_STORAGE_TUNNEL_URL);

const config: NextConfig = {
  // Next refuses to pull TS/TSX directly from workspace packages by default.
  // `transpilePackages` tells it to include them in the compile pipeline,
  // which matches how ui-smoke wires up workspace deps.
  transpilePackages: [
    '@modules-fm/auth',
    '@modules-fm/db',
    '@modules-fm/domains',
    '@modules-fm/env',
    '@modules-fm/module-kit',
    '@modules-fm/modules',
    '@modules-fm/orpc',
    '@modules-fm/router',
    '@modules-fm/tenant',
    '@modules-fm/ui',
  ],
  images: {
    remotePatterns: [supabasePattern, tunnelPattern].filter(
      (p): p is NonNullable<typeof p> => p !== null,
    ),
  },
};

export default config;
