import type { MetadataRoute } from "next";
import { getPublishedProjects } from "@/lib/site/projects";

const PAGES = ["", "/services", "/portfolio", "/how-we-work", "/about", "/request", "/privacy", "/terms"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  const result = await getPublishedProjects();
  const projects = result.ok ? result.projects.map((p) => `/portfolio/${p.slug}`) : [];
  return [...PAGES, ...projects].map((p) => ({ url: `${site}${p}` }));
}
