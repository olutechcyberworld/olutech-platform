import type { Metadata } from "next";
import { Suspense } from "react";
import { COPY } from "@/lib/intake/copy";
import { PageHero } from "../_components/ui";
import { RequestForm } from "./request-form";

export const metadata: Metadata = {
  title: COPY.title,
  description: COPY.intro,
  alternates: { canonical: "/request" },
};

// The page itself is static; the form reads the address bar and the visitor's
// sign-in state in the browser, inside a Suspense boundary. The form keeps its own
// (Tailwind) styling and sits in a card that carries the Digital Lab frame.
export default function RequestPage() {
  return (
    <>
      <PageHero eyebrow="Start a request" title={COPY.title} lede={COPY.intro} />
      <div className="form-wrap">
        <div className="form-card">
          <Suspense fallback={<p className="text-sm">Loading the form...</p>}>
            <RequestForm />
          </Suspense>
        </div>
      </div>
    </>
  );
}
