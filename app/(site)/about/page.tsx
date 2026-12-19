import type { Metadata } from "next";
import Link from "next/link";
import { BRAND, ROOT_SITE, SISTER_SERVICES } from "@/lib/site/config";
import { PageHero, PrimaryLink, WhatsAppButton } from "../_components/ui";

export const metadata: Metadata = {
  title: "About",
  description:
    "Olutech Digital Lab is the engineering service of Olutech DigitalHub in Ilorin, Nigeria: embedded systems, IoT, circuit design, debugging and prototypes.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="About"
        title={`About ${BRAND.name}`}
        lede="The engineering service of Olutech DigitalHub, built around projects that have to work and be understood."
      />
      <div className="page-body">
        <div className="prose">
          <p>
            {BRAND.name} works on embedded systems, IoT and the circuits and documentation around them. It is one of the
            three services of <a href={ROOT_SITE}>{BRAND.umbrella}</a>, a registered business in Ilorin, Kwara State,
            Nigeria ({BRAND.legalName}, {BRAND.registration}). The other two are{" "}
            <a href={SISTER_SERVICES[0].href}>{SISTER_SERVICES[0].name}</a> and{" "}
            <a href={SISTER_SERVICES[1].href}>{SISTER_SERVICES[1].name}</a>.
          </p>

          <h2>What we do</h2>
          <p>
            We write and review firmware, connect sensors and cloud dashboards, draw circuits and system diagrams, choose
            parts that can be bought in Nigeria, test ideas in simulation, find faults, and build and bench test
            prototypes. The documentation follows the format you need, including report chapters where an institution
            requires them. The{" "}
            <Link href="/services">services page</Link> lists every service.
          </p>

          <h2>How we think about the work</h2>
          <p>
            A project is only finished when the person who owns it can explain it. For that reason a job ends with the
            manuals and a walkthrough listed in the quote, and we keep the public showcase anonymised and limited to what
            is safe to show.
          </p>

          <h2>Remote first</h2>
          <p>
            Most of the work is delivered by email and WhatsApp, so where you are matters little. Hardware is built by
            arrangement and sent by courier or collected.
          </p>

          <div className="actions">
            <PrimaryLink href="/request">Start a request</PrimaryLink>
            <WhatsAppButton />
          </div>
        </div>
      </div>
    </>
  );
}
