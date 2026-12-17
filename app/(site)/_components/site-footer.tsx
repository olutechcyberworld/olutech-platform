import Link from "next/link";
import { BRAND, FOOTER_LINKS, NAV, whatsappLink } from "@/lib/site/config";

export function SiteFooter() {
  const wa = whatsappLink("Hello Olutech, I have a question.");
  return (
    <footer className="mt-auto border-t border-line bg-white">
      <div className="mx-auto grid w-full max-w-5xl gap-8 px-5 py-10 sm:grid-cols-3">
        <div>
          <p className="font-display text-lg font-semibold">{BRAND.name}</p>
          <p className="mt-2 text-sm text-muted">
            Embedded systems, IoT and edge-AI project support, based in Nigeria.
          </p>
        </div>
        <nav aria-label="Footer">
          <p className="text-sm font-semibold">Pages</p>
          <ul className="mt-2 space-y-1.5 text-sm">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="hover:text-brand-deep hover:underline">
                  {n.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/request" className="hover:text-brand-deep hover:underline">
                Start a request
              </Link>
            </li>
          </ul>
        </nav>
        <div>
          <p className="text-sm font-semibold">Talk to us</p>
          <ul className="mt-2 space-y-1.5 text-sm">
            {wa ? (
              <li>
                <a href={wa} target="_blank" rel="noopener noreferrer" className="hover:text-brand-deep hover:underline">
                  WhatsApp chat
                </a>
              </li>
            ) : null}
            {FOOTER_LINKS.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="hover:text-brand-deep hover:underline">
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="border-t border-line px-5 py-4 text-center text-xs text-muted">
        &copy; {BRAND.name}. All rights reserved.
      </p>
    </footer>
  );
}
