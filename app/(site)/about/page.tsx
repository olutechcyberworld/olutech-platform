import type { Metadata } from "next";
import { PageTitle, Prose, PrimaryLink, WhatsAppButton } from "../_components/ui";

export const metadata: Metadata = {
  title: "About",
  description:
    "Olutech Cyberworld is an engineering practice in Nigeria. Its Innovation Hub focuses on embedded systems, IoT and edge AI.",
};

export default function AboutPage() {
  return (
    <Prose>
      <PageTitle lead="An engineering practice in Nigeria, built around projects that have to work and be understood.">
        About Olutech Cyberworld
      </PageTitle>

      <p>
        Olutech Cyberworld works on embedded systems, IoT and edge AI. This site belongs to the Olutech Innovation
        Hub, the part of the practice that takes on build support, documentation and system design for individuals and groups.
      </p>

      <h2>What we do</h2>
      <p>
        We design systems, write and review firmware, build and test hardware, and produce the documentation and
        diagrams that explain them. The documentation follows the format you need, including your institution&rsquo;s chapter
        structure and APA references where they are required.
      </p>

      <h2>How we think about the work</h2>
      <p>
        A project is only finished when the person who owns it can explain it. For that reason every project ends
        with a walkthrough, and we keep the public showcase anonymised and limited to what is safe to show.
      </p>

      <div className="flex flex-wrap gap-3 pt-4">
        <PrimaryLink href="/request">Start a request</PrimaryLink>
        <WhatsAppButton />
      </div>
    </Prose>
  );
}
