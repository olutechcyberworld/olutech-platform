import type { Metadata } from "next";
import Link from "next/link";
import { SCHEDULE_PATH } from "@/lib/site/config";
import { PageHero, PrimaryLink, WhatsAppButton } from "../_components/ui";

export const metadata: Metadata = {
  title: "How we work",
  description:
    "How a Digital Lab job runs from request to handover: quote, deposit, build and walkthrough, what is delivered remotely, and how we handle your files and our public showcase.",
  alternates: { canonical: "/how-we-work" },
};

export default function HowWeWorkPage() {
  return (
    <>
      <PageHero
        eyebrow="How we work"
        title="From your first message to handover"
        lede="A clear decision point at every stage, and nothing built or charged before you agree."
      />
      <div className="page-body">
        <div className="prose">
          <h2>1. You send a request</h2>
          <p>
            Use the request form and describe what the system should do. You can add photos of a sketch, a circuit or a
            requirement sheet if you are signed in. If you prefer, message us on WhatsApp instead. After you send the form
            you receive a private link by email where you can follow its status.
          </p>

          <h2>2. We review and quote</h2>
          <p>
            We read the request and ask questions if something is unclear. You then receive a written quote with what we
            will build, fix or document, what you must supply, the price and the delivery time. Work outside the agreed
            scope is quoted before it begins.
          </p>

          <h2>3. Deposit and start</h2>
          <p>
            Work starts after you accept the quote and we confirm a 50 percent deposit. Payment is by bank transfer with a
            reference we give you, and we confirm it against our bank statement, not against a screenshot alone. The
            balance is due before handover.
          </p>

          <h2>4. Build and handover</h2>
          <p>
            We build and test, then hand over the manuals and the walkthrough listed in the quote. The walkthrough explains
            how the system was designed, how each part works and how to demonstrate it, so you can maintain it and explain
            it in your own words. A defect in our work reported within 14 days after delivery is corrected without
            charge.
          </p>

          <h2>Remote work and hardware</h2>
          <p>
            Firmware, circuit drawings, simulations and troubleshooting are delivered digitally by email or WhatsApp.
            Physical prototypes are built and bench tested in milestones and reach you by courier or arranged pickup. The
            quote states who supplies the parts, how the hardware reaches you and who bears the risk in transit.
          </p>

          <h2>Your files and our showcase</h2>
          <p>
            Photos you send are checked and rebuilt on our servers before anyone opens them, and hidden camera and location
            data is removed. We never publish source code, full schematics, pin mappings or any detail that identifies you
            or your organisation.
          </p>
          <p>
            We may show an anonymised version of finished work to help other people understand what we do. That happens
            only with your permission for that order, and you can withdraw it at any time. You keep access to your own
            work either way. The details are in the{" "}
            <Link href={`${SCHEDULE_PATH}#privacy`}>Digital Lab privacy schedule</Link>.
          </p>

          <h2>Your project, your responsibility</h2>
          <p>
            We provide build support, documentation help and explanations. If your project is for a school, a sponsor or
            another institution, follow its rules on what outside help is allowed and describe truthfully who did what.
            Either way, use the walkthrough to make sure you can present the work in your own words.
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
