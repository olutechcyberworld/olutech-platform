import Image from "next/image";
import Link from "next/link";
import { BRAND, NAV } from "@/lib/site/config";

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label={`${BRAND.name}, home`}>
      <Image src="/brand/olutech-mark.png" alt="" width={30} height={35} priority className="h-8 w-auto" />
      <span className="font-display text-lg font-semibold tracking-tight">{BRAND.name}</span>
    </Link>
  );
}

const cta =
  "inline-flex min-h-10 items-center rounded-md bg-brand-deep px-4 text-sm font-semibold text-white hover:bg-ink";

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 py-3">
        <Brand />

        <nav aria-label="Main" className="hidden items-center gap-6 sm:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="text-sm font-medium hover:text-brand-deep">
              {n.label}
            </Link>
          ))}
          <Link href="/request" className={cta}>
            Start a request
          </Link>
        </nav>

        {/* Small screens: a native disclosure, so it works without scripts. */}
        <details className="relative sm:hidden">
          <summary className="flex min-h-10 cursor-pointer list-none items-center rounded-md border-2 border-brand-deep px-3 text-sm font-semibold text-brand-deep">
            Menu
          </summary>
          <nav
            aria-label="Main"
            className="absolute right-0 z-20 mt-2 flex w-56 flex-col gap-1 rounded-md border border-line bg-white p-2 shadow-lg"
          >
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded px-3 py-2.5 text-base font-medium hover:bg-mint">
                {n.label}
              </Link>
            ))}
            <Link href="/request" className={`${cta} mt-1 justify-center`}>
              Start a request
            </Link>
          </nav>
        </details>
      </div>
    </header>
  );
}
