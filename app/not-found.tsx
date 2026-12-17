import type { Metadata } from "next";
import { NotFoundContent } from "./(site)/_components/not-found-content";
import { SiteFooter } from "./(site)/_components/site-footer";
import { SiteHeader } from "./(site)/_components/site-header";

export const metadata: Metadata = { title: "Page not found" };

// Shown for addresses that match no page at all. Outside the public site's
// layout, so it brings its own header and footer.
export default function RootNotFound() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <NotFoundContent />
      </main>
      <SiteFooter />
    </>
  );
}
