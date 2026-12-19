import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { BRAND } from "@/lib/site/config";
import { SiteNav, SiteNavFallback } from "./site-nav";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="wrap header-row">
        <Link className="brand" href="/" aria-label={`${BRAND.name}, home`}>
          <Image src="/brand/olutech-wordmark.webp" alt="" width={360} height={209} priority />
          <span className="brand-label">{BRAND.short}</span>
        </Link>
        {/* usePathname needs a Suspense boundary under Cache Components. */}
        <Suspense fallback={<SiteNavFallback />}>
          <SiteNav />
        </Suspense>
        <Link className="button header-cta" href="/request">
          Start a request
        </Link>
      </div>
    </header>
  );
}
