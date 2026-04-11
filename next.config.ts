import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output for minimal Mac Mini footprint
  output: "standalone",
  images: {
    // Disable image optimization to prevent CPU spikes on older hardware
    unoptimized: true,
  },
  experimental: {
    // Faster cold starts
    optimizeCss: false,
  },
};

export default nextConfig;
