import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentUpgrade: "security",
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Dev bundles and the HMR socket check Origin. MagicDNS is <machine>.<tailnet>.ts.net,
  // and `**.ts.net` matches every label under ts.net. This does not publish the port.
  allowedDevOrigins: ["127.0.0.1", "**.ts.net"],
  serverExternalPackages: ["@modelcontextprotocol/sdk"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
