import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { publicClient } from "./public-client";

export type PublicService = {
  slug: string;
  name: string;
  summary: string;
  description: string | null;
  startingPriceMinor: number | null;
  currency: string;
  deliveryDays: number | null;
};

export type ServicesResult =
  | { ok: true; services: PublicService[] }
  | { ok: false };

/**
 * Active services, cached for an hour. A failed lookup is remembered for only
 * a few seconds so a brief outage does not hide the list for long. Tag:
 * "services" (an admin action can refresh it with revalidateTag).
 */
export async function getServices(): Promise<ServicesResult> {
  "use cache";
  cacheTag("services");

  try {
    const { data, error } = await publicClient()
      .from("services")
      .select("slug, name, summary, description, starting_price_minor, currency, delivery_days")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (error) throw error;

    cacheLife("hours");
    return {
      ok: true,
      services: (data ?? []).map((r) => ({
        slug: r.slug,
        name: r.name,
        summary: r.summary,
        description: r.description,
        startingPriceMinor: r.starting_price_minor,
        currency: (r.currency ?? "NGN").trim(),
        deliveryDays: r.delivery_days,
      })),
    };
  } catch (e) {
    console.error("[site] services lookup failed", e instanceof Error ? e.message : "unknown");
    cacheLife("seconds");
    return { ok: false };
  }
}

/** "From NGN 50,000" from minor units, or null when no price is set. */
export function formatStartingPrice(minor: number | null, currency: string): string | null {
  if (minor === null || !Number.isFinite(minor) || minor < 0) return null;
  const major = minor / 100;
  try {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency,
      maximumFractionDigits: major % 1 === 0 ? 0 : 2,
    }).format(major);
  } catch {
    return `${currency} ${major.toLocaleString("en-NG")}`;
  }
}
