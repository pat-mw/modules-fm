import type { NextConfig } from 'next';

// Parse the Supabase URL once at config time so `next/image`'s
// `remotePatterns` reflects the runtime host (local Docker stack vs
// hosted Supabase). The `tenant-assets` bucket is public-read; URL
// shape is `<host>/storage/v1/object/public/tenant-assets/<path>`.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabasePattern = supabaseUrl
  ? (() => {
      const u = new URL(supabaseUrl);
      return {
        protocol: u.protocol.replace(':', '') as 'http' | 'https',
        hostname: u.hostname,
        port: u.port || undefined,
        pathname: '/storage/v1/object/public/**',
      };
    })()
  : null;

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
    remotePatterns: supabasePattern ? [supabasePattern] : [],
  },
  // Hide the Next.js dev-mode segment indicator (the floating "N" badge
  // bottom-left). It overlays the marketing landing's hero canvas and
  // makes design review noisy. Production builds never render it
  // regardless — this just silences it in dev.
  devIndicators: false,
};

export default config;
