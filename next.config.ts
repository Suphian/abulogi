import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep Tailwind compilation when running with --webpack on restricted networks.
  webpack(config) {
    config.module.rules.push({
      test: /[\\/]src[\\/]app[\\/]globals\.css$/,
      enforce: "pre",
      use: ["@tailwindcss/turbopack"],
    });
    return config;
  },
  poweredByHeader: false,
  experimental: { optimizePackageImports: ["motion/react"] },
  async redirects() {
    return [
      { source: "/shop/routes", destination: "/shop/shipments", permanent: false },
      { source: "/shop/inventory", destination: "/shop/shipments", permanent: false },
      { source: "/dispatch/pickups", destination: "/dispatch?chip=pickups", permanent: false },
    ];
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Robots-Tag", value: "noindex" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(self)" },
        { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'" },
      ],
    }];
  },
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
