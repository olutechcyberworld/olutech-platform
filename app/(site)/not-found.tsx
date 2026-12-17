import type { Metadata } from "next";
import { NotFoundContent } from "./_components/not-found-content";

export const metadata: Metadata = { title: "Page not found" };

// Shown when a page inside the public site calls notFound(), for example an
// unknown or withdrawn project. The site header and footer come from the layout.
export default function SiteNotFound() {
  return (
    <main>
      <NotFoundContent />
    </main>
  );
}
