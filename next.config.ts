import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The privacy and terms wording for this service now lives in one schedule page.
  // Old links keep working.
  async redirects() {
    return [
      { source: "/privacy", destination: "/schedule#privacy", permanent: true },
      { source: "/terms", destination: "/schedule#service-terms", permanent: true },
    ];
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
