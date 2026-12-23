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
      // About and How we work are sections of the home page now.
      { source: "/about", destination: "/#about", permanent: true },
      { source: "/how-we-work", destination: "/#how-it-works", permanent: true },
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
