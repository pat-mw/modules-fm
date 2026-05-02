import type { NextConfig } from "next";

const config: NextConfig = {
  // Let Next transpile our workspace packages' TS source directly, rather
  // than requiring them to publish a build artifact.
  transpilePackages: [
    "@modules-fm/audio-ui",
    "@modules-fm/auth",
    "@modules-fm/db",
    "@modules-fm/domains",
    "@modules-fm/env",
    "@modules-fm/orpc",
    "@modules-fm/tenant",
    "@modules-fm/ui",
  ],
  experimental: {
    // Tailwind v4 picks up @source lines in CSS; no special config needed here.
  },
};

export default config;
