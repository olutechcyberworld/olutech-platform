import type { Metadata } from "next";
import { PageTitle, Prose, PrimaryLink, WhatsAppButton } from "../_components/ui";

export const metadata: Metadata = {
  title: "How we work",
  description:
    "How an Olutech project runs from request to hand-over: quote, deposit, build and walkthrough, and how we handle your files and our public showcase.",
};

export default function HowWeWorkPage() {
  return (
    <Prose>
      <PageTitle lead="From your first message to the hand-over, with a clear decision point at each stage.">
        How we work
      </PageTitle>

      <h2>1. You send a request</h2>
      <p>
        Use the request form and describe what the project should do. You can add a photo of a sketch, a circuit
        or a requirement sheet if you are signed in. If you prefer, message us on WhatsApp instead. After you send
        the form you receive a private link by email where you can follow the status of your request.
      </p>

      <h2>2. We review and quote</h2>
      <p>
        We read the request and ask questions if something is unclear. You then receive a quote with the scope,
        the price and the delivery time. Nothing is built, and nothing is charged, until you approve the quote.
      </p>

      <h2>3. Deposit and start</h2>
      <p>
        Work starts once you accept the quote and the deposit is confirmed. Payment is by bank transfer with a
        reference we give you, and we confirm it against our bank statement before work begins. The deposit
        amount is stated in your quote.
      </p>

      <h2>4. Build and hand-over</h2>
      <p>
        We build and document the project, then hand it over with a walkthrough. The walkthrough explains how the
        system was designed, how each part works and how to demonstrate it, so you can answer questions about it
        yourself.
      </p>

      <h2>Your files and our showcase</h2>
      <p>
        Photos you send are checked and rebuilt on our servers before anyone opens them, and hidden camera data is
        removed. We never publish source code, full schematics, pin mappings or any detail that identifies you,
        your institution or your organisation.
      </p>
      <p>
        We may show an anonymised version of finished work to help other people understand what we do. For work
        built through this platform, that happens only with your permission, and you can withdraw it at any time.
        You keep access to your own work either way.
      </p>

      <h2>Your project, your responsibility</h2>
      <p>
        We provide build support, documentation help and explanations. If your project is for a school or another
        institution, please follow its rules on what help is allowed. Either way, use the walkthrough to make sure
        you can present the work in your own words.
      </p>

      <div className="flex flex-wrap gap-3 pt-4">
        <PrimaryLink href="/request">Start a request</PrimaryLink>
        <WhatsAppButton />
      </div>
    </Prose>
  );
}
