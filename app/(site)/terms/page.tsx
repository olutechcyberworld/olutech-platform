import type { Metadata } from "next";
import { DraftNotice, PageTitle, Prose } from "../_components/ui";

export const metadata: Metadata = {
  title: "Terms of service",
  description: "The terms that apply when you request and receive work from Olutech Cyberworld.",
};

export default function TermsPage() {
  return (
    <Prose>
      <PageTitle>Terms of service</PageTitle>
      <DraftNotice />

      <h2>What these terms cover</h2>
      <p>
        These terms apply to requests you send us and to work we carry out for you. A quote we send you states the
        scope, the price and the delivery time for your project, and forms part of the agreement once you accept it.
      </p>

      <h2>Quotes, deposit and payment</h2>
      <p>
        Work begins after you accept a quote and the deposit is confirmed. Payments are made by bank transfer using
        the reference we give you. We confirm a payment against our bank statement, not against a screenshot alone.
        [Confirm the deposit share, the balance due date and the refund position.]
      </p>

      <h2>Changes and revisions</h2>
      <p>[Define how many revision rounds are included and how changes to the scope are quoted.]</p>

      <h2>Support, not substitution</h2>
      <p>
        We provide build support, documentation help and explanations. If your project is for a school or
        another institution, you are responsible for following its rules on what help is allowed, and in every
        case for how you present the work. The walkthrough at the end
        of a project is there so that you understand it.
      </p>

      <h2>Ownership and reuse</h2>
      <p>[Legal review: who owns the finished work, what we may reuse in general form, and what stays confidential.]</p>

      <h2>Showing work publicly</h2>
      <p>
        For work built through this platform, we may show an anonymised version publicly only if you give your
        permission. You can give or withdraw it at any time from your account. We never publish source code, full
        schematics, pin mappings, credentials or details that identify you, your institution or your organisation.
      </p>

      <h2>Liability and disputes</h2>
      <p>[Legal review: limits of liability, governing law and how disputes are handled.]</p>
    </Prose>
  );
}
