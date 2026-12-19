import type { Metadata } from "next";
import { LabShell } from "./(site)/_components/lab-shell";
import { NotFoundContent } from "./(site)/_components/not-found-content";

export const metadata: Metadata = { title: "Page not found" };

// Shown for addresses that match no page at all. It sits outside the public
// site's layout, so it brings its own frame.
export default function RootNotFound() {
  return (
    <LabShell>
      <NotFoundContent />
    </LabShell>
  );
}
