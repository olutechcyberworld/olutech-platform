import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PrimaryLink, Section, WhatsAppButton } from "./_components/ui";

export const metadata: Metadata = {
  title: { absolute: "Olutech Cyberworld | Embedded systems and IoT project support" },
  description:
    "Embedded, IoT and edge-AI projects designed, built and documented for individuals and groups, with a walkthrough so you can explain and stand behind the work.",
};

const HELP = [
  {
    name: "Hardware and firmware builds",
    text: "ESP32 and other microcontroller projects: sensing, control, displays, connectivity and the firmware behind them.",
  },
  {
    name: "IoT and edge AI",
    text: "Devices that report to dashboards and the cloud, and systems that make decisions on the device itself.",
  },
  {
    name: "Project documentation",
    text: "Technical documentation for your project, including report chapters on design, implementation and results where your institution requires them.",
  },
  {
    name: "Diagrams and system design",
    text: "Block diagrams, circuit and architecture drawings and flowcharts that show how the system fits together.",
  },
] as const;

const STEPS = [
  {
    name: "Send a request",
    text: "Describe the project in a few lines. If you sign in, you can attach photos.",
  },
  {
    name: "We review it",
    text: "We ask questions if something is unclear, then send a quote with the scope and delivery time. Nothing is built until you approve it.",
  },
  {
    name: "You approve and pay a deposit",
    text: "Work starts once you accept the quote and the deposit is confirmed.",
  },
  {
    name: "We build and hand over",
    text: "You receive the finished work and a walkthrough of how it was built and how it works.",
  },
] as const;

export default function HomePage() {
  return (
    <main>
      {/* The one bold move: the Olutech mark, oversized and cropped by the edge of the page. */}
      <section className="relative overflow-hidden bg-mint">
        <Image
          src="/brand/olutech-mark.png"
          alt=""
          width={544}
          height={640}
          priority
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 top-1/2 hidden h-[34rem] w-auto -translate-y-1/2 select-none md:block lg:-right-10 lg:h-[40rem]"
        />
        <div className="relative mx-auto w-full max-w-5xl px-5 py-14 sm:py-20 lg:py-28">
          <h1 className="max-w-2xl font-display text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
            Embedded and IoT projects that work, and that you can explain.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed">
            Olutech Cyberworld designs, builds and documents embedded systems, IoT and edge-AI projects for
            individuals and groups. Every project ends with a walkthrough, so you understand what was built
            and can stand behind it.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <PrimaryLink href="/request">Start a request</PrimaryLink>
            <WhatsAppButton />
          </div>
        </div>
      </section>

      <Section title="What we help with">
        <ul className="divide-y divide-line border-y border-line">
          {HELP.map((h) => (
            <li key={h.name} className="grid gap-1 py-5 sm:grid-cols-[16rem_1fr] sm:gap-8">
              <h3 className="font-display text-lg font-semibold">{h.name}</h3>
              <p className="max-w-prose text-muted">{h.text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6">
          <Link href="/services" className="font-semibold text-brand-deep underline">
            See all services
          </Link>
        </p>
      </Section>

      <Section title="How a project runs" tint>
        <ol className="grid gap-6 sm:grid-cols-2">
          {STEPS.map((s, i) => (
            <li key={s.name} className="flex gap-4">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-deep font-display font-semibold text-white"
              >
                {i + 1}
              </span>
              <div>
                <h3 className="font-display text-lg font-semibold">{s.name}</h3>
                <p className="mt-1 max-w-prose">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-8">
          <Link href="/how-we-work" className="font-semibold text-brand-deep underline">
            Read how we work in more detail
          </Link>
        </p>
      </Section>

      <Section title="Your project, your responsibility">
        <p className="max-w-prose text-lg leading-relaxed">
          We provide build support, documentation help and clear explanations. If your project is for a school or
          another institution, please follow its rules on what help is allowed. Either way, use the walkthrough to
          make sure you can present the work in your own words.
        </p>
      </Section>

      <Section tint>
        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight">Have a project in mind?</h2>
            <p className="mt-2 max-w-prose">A short description is enough to begin. We reply with questions or a quote.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <PrimaryLink href="/request">Start a request</PrimaryLink>
            <WhatsAppButton />
          </div>
        </div>
      </Section>
    </main>
  );
}
