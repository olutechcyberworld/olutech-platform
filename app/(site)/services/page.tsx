import type { Metadata } from "next";
import { Suspense } from "react";
import { formatStartingPrice, getServices, type PublicService } from "@/lib/site/services";
import { PageTitle, PrimaryLink, Section, SecondaryLink, WhatsAppButton } from "../_components/ui";

export const metadata: Metadata = {
  title: "Services",
  description:
    "Hardware and firmware builds, IoT and edge AI, project documentation and system diagrams, with a walkthrough at the end of every project.",
};

function ServiceItem({ s }: { s: PublicService }) {
  const price = formatStartingPrice(s.startingPriceMinor, s.currency);
  return (
    <li className="py-7">
      <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:gap-10">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">{s.name}</h2>
          <p className="mt-2 max-w-prose">{s.summary}</p>
          {s.description ? <p className="mt-2 max-w-prose text-muted">{s.description}</p> : null}
          <p className="mt-3 text-sm text-muted">
            {price ? `From ${price}. ` : "The price depends on the scope. "}
            {s.deliveryDays ? `Typical delivery is about ${s.deliveryDays} days.` : "We confirm the delivery time in the quote."}
          </p>
        </div>
        <div className="sm:pt-1">
          <SecondaryLink href={`/request?service=${encodeURIComponent(s.slug)}`}>Request this service</SecondaryLink>
        </div>
      </div>
    </li>
  );
}

async function ServiceList() {
  const result = await getServices();

  if (!result.ok) {
    return (
      <p className="max-w-prose">
        The list of services could not be loaded just now. You can still describe what you need on the request
        form, or message us on WhatsApp.
      </p>
    );
  }
  if (result.services.length === 0) {
    return (
      <p className="max-w-prose">
        Our service packages are being finalised. Tell us what you need and we will quote it.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line border-y border-line">
      {result.services.map((s) => (
        <ServiceItem key={s.slug} s={s} />
      ))}
    </ul>
  );
}

export default function ServicesPage() {
  return (
    <main>
      <Section>
        <div className="space-y-4">
          <PageTitle lead="Every project is quoted after we understand it, and ends with a walkthrough of how it works.">
            Services
          </PageTitle>
        </div>
        <div className="mt-8">
          <Suspense fallback={<p className="text-muted">Loading services...</p>}>
            <ServiceList />
          </Suspense>
        </div>
      </Section>
      <Section tint>
        <h2 className="font-display text-2xl font-semibold tracking-tight">Not sure which one fits?</h2>
        <p className="mt-2 max-w-prose">Describe the project and we will tell you what it needs.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <PrimaryLink href="/request">Start a request</PrimaryLink>
          <WhatsAppButton />
        </div>
      </Section>
    </main>
  );
}
