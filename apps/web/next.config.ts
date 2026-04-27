import type { NextConfig } from 'next';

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
};

export default config;
