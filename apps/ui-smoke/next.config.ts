import type { NextConfig } from "next";

const config: NextConfig = {
  // Allow Next to transpile our workspace packages' source TS/TSX directly.
  transpilePackages: ["@modules-fm/ui"],
  experimental: {
    // Tailwind v4 picks up @source lines in CSS; no special config needed here.
  },
};

export default config;
