import type { MetadataRoute } from "next";

// Search engines are kept out until NEXT_PUBLIC_ALLOW_INDEXING is "true"
// (set it only at the real launch). Private areas stay excluded either way.
export default function robots(): MetadataRoute.Robots {
  const allow = process.env.NEXT_PUBLIC_ALLOW_INDEXING === "true";
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
  return {
    rules: allow
      ? { userAgent: "*", allow: "/", disallow: ["/admin", "/dashboard", "/track", "/api", "/auth", "/login"] }
      : { userAgent: "*", disallow: "/" },
    ...(allow && site ? { sitemap: `${site}/sitemap.xml` } : {}),
  };
}
