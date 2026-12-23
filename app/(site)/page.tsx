import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { CATALOGUE } from "@/lib/site/catalogue";
import { BRAND, CONTACT, ROOT_SITE, SCHEDULE_PATH, SISTER_SERVICES, whatsappLink } from "@/lib/site/config";
import { getPublishedProjects } from "@/lib/site/projects";
import { FlipCard, ServiceFinder, Typewriter } from "./_components/interactive";
import { Icon } from "./_components/icons";
import { ProjectCard } from "./_components/project-card";
import { HeroBackdrop, SectionHead, delay } from "./_components/ui";

export const metadata: Metadata = {
  title: { absolute: "Olutech Digital Lab | Embedded systems and IoT engineering support" },
  description:
    "Firmware, circuit design, debugging and prototypes for individuals, groups and small businesses. Every job starts with a written quote and ends with the manuals and a walkthrough.",
  alternates: { canonical: "/" },
};

const typedPhrases = ["embedded firmware.", "IoT dashboards.", "circuits and documentation.", "working prototypes."];

const steps = [
  {
    title: "Describe the job",
    text: "Tell us what the system should do and what you already have. Sign in with Google only if you want to attach photos.",
  },
  {
    title: "Read the quote",
    text: "You receive a written scope, a price and a delivery time. Nothing is built or charged until you accept.",
  },
  {
    title: "Pay the deposit",
    text: "Work starts once a 50 percent deposit is confirmed against our bank statement. The balance is due before handover.",
  },
  {
    title: "Receive and understand",
    text: "You get the work with the manuals and walkthrough listed in your quote, so you can run it and explain it yourself.",
  },
];

const standards = [
  {
    term: "Scope and price come first",
    detail:
      "A written quote says what we will build, fix or document, what you must supply, the price and the delivery time.",
  },
  {
    term: "A reference and a private link",
    detail: "Every request gets a short reference code and an emailed link where you can follow its status.",
  },
  {
    term: "You keep the knowledge",
    detail:
      "Manuals and a walkthrough come with the work, so you can maintain the system and explain it in your own words.",
  },
  {
    term: "Payment by bank transfer",
    detail:
      "We confirm each payment against our bank statement, never against a screenshot alone, and we never ask for card details.",
  },
  {
    term: "Your files stay private",
    detail:
      "Photos are rebuilt as clean images with location and device details removed. We show finished work publicly only in anonymised form, and only with your permission.",
  },
];

const straightTalk = [
  {
    icon: "remote" as const,
    term: "Remote first",
    detail:
      "Firmware, schematics, simulations and troubleshooting are delivered digitally by email or WhatsApp. No travel, no waiting for a parcel.",
  },
  {
    icon: "hybrid" as const,
    term: "Hardware by arrangement",
    detail:
      "Physical prototypes are built and bench tested in milestones, then sent by courier or collected. Parts and hardware are quoted separately.",
  },
  {
    icon: "caution" as const,
    term: "Prototypes, not certified products",
    detail:
      "We build for demonstration, learning and evaluation. They are not designed for safety-critical, medical or life-support use, and the quote says who installs and tests anything on mains power.",
  },
  {
    icon: "honest" as const,
    term: "Honest about who built what",
    detail:
      "We name third-party and open-source components and state what we built. If your project is for an institution or sponsor, follow its rules on outside help.",
  },
];

const faqs = [
  {
    q: "What do I send with a request?",
    a: "The board or platform you have in mind, what the system should do, the sensors or modules you plan to use and when you need it. For a fault, add a photo or list of your wiring. A rough idea is enough to start, and we ask if something is missing.",
  },
  {
    q: "Do I need an account?",
    a: "Not for a text request. You sign in with Google only to attach photos. If you cannot or prefer not to, send your files on WhatsApp instead.",
  },
  {
    q: "How does payment work?",
    a: "After you accept a written quote you pay a 50 percent deposit by bank transfer, using the reference we give you. We confirm the credit and then start. The balance is due before handover.",
  },
  {
    q: "Can you help without seeing my hardware?",
    a: "Yes for most jobs. Firmware, schematics, simulations and guided troubleshooting are done remotely. For fault finding, keep your hardware powered down at the start and a digital multimeter ready.",
  },
  {
    q: "What do I receive at the end?",
    a: "The manuals and walkthrough listed in your quote. Depending on the job that can include clean source code, schematics, wiring diagrams and walkthrough notes.",
  },
  {
    q: "Can you help with a school or university project?",
    a: "Yes, as build support, documentation and explanation. Check your institution's rules on outside help first, use the walkthrough to present the work in your own words, and describe truthfully who did what.",
  },
  {
    q: "What if I want something extra later?",
    a: "Work outside the agreed scope is quoted before it begins, so nothing is added to your bill without your agreement.",
  },
  {
    q: "What if something fails after delivery?",
    a: "We correct, without charge, a defect in our work reported within 14 days after delivery. Further help is quoted. This does not limit your rights under consumer protection law.",
  },
  {
    q: "Will my project be shown publicly?",
    a: "Only in anonymised form and only with your permission for that order. You can agree, decline or withdraw at any time, and it never affects your access to your work. We never publish your source code, full schematics or identity.",
  },
  {
    q: "Is Digital Lab the same as Olutech DigitalHub?",
    a: "Digital Lab is one of the three services of Olutech DigitalHub, next to the Digital Cafe and the Digital Research Desk. Each has its own site and its own short terms.",
  },
];

function jsonLd() {
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ProfessionalService",
        name: BRAND.name,
        description: "Embedded systems and IoT engineering support: firmware, circuits, debugging and prototypes.",
        ...(site ? { url: site } : {}),
        parentOrganization: { "@type": "Organization", name: BRAND.umbrella, url: "https://olutechworld.com" },
        address: { "@type": "PostalAddress", streetAddress: "14B, Oke-fomon Area", addressLocality: "Ilorin", addressRegion: "Kwara", addressCountry: "NG" },
        email: CONTACT.hello,
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: "Digital Lab services",
          itemListElement: CATALOGUE.flatMap((g) =>
            g.services.map((s) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: s.name, description: s.summary } })),
          ),
        },
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  };
}

async function RecentBuilds() {
  const result = await getPublishedProjects();
  if (!result.ok || result.projects.length === 0) return null;
  const shown = result.projects.slice(0, 3);
  return (
    <section className="section" aria-labelledby="builds-title">
      <div className="wrap">
        <SectionHead eyebrow="From the lab" title="Recent builds" titleId="builds-title">
          <p>Anonymised examples of finished work. Names, source code and full schematics are never shown.</p>
        </SectionHead>
        <ul className="project-grid">
          {shown.map((p) => (
            <ProjectCard key={p.slug} p={p} level={3} />
          ))}
        </ul>
        <p className="section-more">
          <Link className="text-link" href="/portfolio">
            See the whole portfolio
          </Link>
        </p>
      </div>
    </section>
  );
}

export default function Home() {
  const wa = whatsappLink("Hello Olutech, I need help with ");
  const ld = JSON.stringify(jsonLd()).replace(/</g, "\\u003c");
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />

      {/* HERO */}
      <section className="hero" id="top" aria-labelledby="hero-title">
        <HeroBackdrop />
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <p className="hero-brand">{BRAND.name}</p>
            <h1 id="hero-title">
              <Typewriter
                prefix="Engineering support for"
                phrases={typedPhrases}
                summary="Engineering support for embedded firmware, IoT dashboards, circuits and documentation, and working prototypes."
              />
            </h1>
            <p className="lede">
              Firmware, circuits, debugging and prototypes for individuals, groups and small businesses. Every job starts
              with a written quote and ends with the manuals and a walkthrough.
            </p>
            <div className="actions">
              <Link className="button button-white" href="/request">
                Start a request
              </Link>
              <a className="text-link" href="#find-your-service">
                Not sure what to ask for?
              </a>
            </div>
            <ul className="chips" aria-label="What every request includes">
              <li>Written quote first</li>
              <li>Manuals and walkthrough</li>
              <li>Remote first</li>
            </ul>
          </div>

          <div className="stage" role="group" aria-label="The four kinds of help around the lab">
            <span className="track" aria-hidden="true" />
            <span className="track track-outer" aria-hidden="true" />
            <div className="hub">
              <span className="pulse" aria-hidden="true" />
              <span className="pulse pulse-late" aria-hidden="true" />
              <Image src="/brand/olutech-symbol.webp" alt="Olutech" width={627} height={729} priority />
            </div>
            <ul className="orbit">
              {CATALOGUE.map((g, i) => (
                <li className="sat" key={g.key} style={{ ["--a" as string]: `${-90 + i * 90}deg` }}>
                  <Link className="sat-card" href={`/services#${g.key}`} data-kind={g.key}>
                    <span className="sat-icon">
                      <Icon name={g.key} />
                    </span>
                    <span className="sat-text">
                      <span className="sat-pre">{g.mode}</span>
                      <span className="sat-name">{g.short}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* SERVICES */}
      <section className="section" id="services" aria-labelledby="services-title">
        <div className="wrap">
          <SectionHead eyebrow="What we do" title="Four kinds of help, one lab" titleId="services-title">
            <p>
              Most of the work happens remotely. Hardware is built by arrangement, in milestones. Open a card to see
              what is inside and where to start.
            </p>
          </SectionHead>
          <ul className="flip-grid">
            {CATALOGUE.map((g, i) => (
              <li key={g.key} className="flip" data-reveal style={delay(i)} data-kind={g.key}>
                <FlipCard
                  id={`group-${g.key}`}
                  name={g.title}
                  front={
                    <>
                      <span className="face-icon">
                        <Icon name={g.key} />
                      </span>
                      <h3>{g.title}</h3>
                      <p className="descriptor">{g.modeLine}</p>
                      <p className="face-lead">{g.lead}</p>
                      <ul className="tag-list tag-list-front">
                        {g.services.map((s) => (
                          <li key={s.slug}>{s.name}</li>
                        ))}
                      </ul>
                      <p className="flip-hint" aria-hidden="true">
                        Hover for details and the link
                      </p>
                    </>
                  }
                  back={
                    <>
                      <p>{g.description}</p>
                      <p className="best-for">Best for: {g.bestFor}</p>
                      <div className="back-actions">
                        <Link className="button button-white" href={`/services#${g.key}`}>
                          See what is included
                        </Link>
                      </div>
                    </>
                  }
                />
              </li>
            ))}
          </ul>
          <p className="section-more">
            <Link className="text-link" href="/services">
              See every service, with what each one needs from you
            </Link>
          </p>
        </div>
      </section>

      {/* FINDER */}
      <section className="section section-chalk" id="find-your-service" aria-labelledby="finder-title">
        <div className="wrap">
          <SectionHead eyebrow="Find your service" title="Not sure what to ask for? Pick the problem." titleId="finder-title">
            <p>Choose the line that sounds closest. We name the service and open a request that is already set to it.</p>
          </SectionHead>
          <div data-reveal style={delay(1)}>
            <ServiceFinder />
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="section" id="how-it-works" aria-labelledby="process-title">
        <div className="wrap">
          <SectionHead eyebrow="How it works" title="Four steps, every time" titleId="process-title">
            <p>The job changes, the path does not. You always know what happens next.</p>
          </SectionHead>
          <ol className="steps">
            {steps.map((step, i) => (
              <li key={step.title} data-reveal style={delay(i)}>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* STANDARDS + SLIP */}
      <section className="section section-forest" id="why-olutech" aria-labelledby="standard-title">
        <div className="wrap split">
          <div className="split-head" data-reveal>
            <p className="eyebrow">What stays the same</p>
            <h2 id="standard-title">Whichever service you choose, these five things hold.</h2>
            <figure className="slip-wrap">
              <div className="slip" role="group" aria-label="Example of a request slip">
                <div className="slip-head">
                  <span>Example request</span>
                  <span className="slip-code" title="Example only">
                    OLU-7C41A9E2
                  </span>
                </div>
                <dl className="slip-fields">
                  <div className="slip-row" style={{ ["--i" as string]: 0 }}>
                    <dt>Service</dt>
                    <dd>Sensor integration and bus configuration</dd>
                  </div>
                  <div className="slip-row" style={{ ["--i" as string]: 1 }}>
                    <dt>Scope</dt>
                    <dd>Power monitor and OLED display on an ESP32, readings every second</dd>
                  </div>
                  <div className="slip-row" style={{ ["--i" as string]: 2 }}>
                    <dt>Price</dt>
                    <dd>Written quote in naira, shown before you pay</dd>
                  </div>
                  <div className="slip-row" style={{ ["--i" as string]: 3 }}>
                    <dt>Delivery</dt>
                    <dd>Stated in the quote, counted from deposit confirmation</dd>
                  </div>
                </dl>
                <ol className="slip-status" aria-label="What happens next">
                  <li className="is-done">Request received</li>
                  <li className="is-done">
                    <span className="stamped">Deposit confirmed</span>
                  </li>
                  <li>In progress</li>
                  <li>Delivered with manuals and walkthrough</li>
                </ol>
              </div>
              <figcaption>Example only. Your own request gets its own code, scope and price.</figcaption>
            </figure>
          </div>
          <dl className="facts facts-dark">
            {standards.map((item, i) => (
              <div key={item.term} data-reveal style={delay(i)}>
                <dt>{item.term}</dt>
                <dd>{item.detail}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* STRAIGHT TALK */}
      <section className="section" aria-labelledby="plain-title">
        <div className="wrap">
          <SectionHead eyebrow="Straight talk" title="What we are, and what we are not" titleId="plain-title">
            <p>
              The full wording is in the <Link href={`${SCHEDULE_PATH}#service-terms`}>Digital Lab service terms</Link>.
            </p>
          </SectionHead>
          <ul className="talk-grid">
            {straightTalk.map((item, i) => (
              <li key={item.term} data-reveal style={delay(i)}>
                <span className="talk-icon">
                  <Icon name={item.icon} size={26} />
                </span>
                <h3>{item.term}</h3>
                <p>{item.detail}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Suspense fallback={null}>
        <RecentBuilds />
      </Suspense>

      {/* ABOUT */}
      <section className="section" id="about" aria-labelledby="about-title">
        <div className="wrap">
          <SectionHead eyebrow="About" title={`About ${BRAND.name}`} titleId="about-title">
            <p>
              The engineering service of <a href={ROOT_SITE}>{BRAND.umbrella}</a>, built around projects that have to work
              and be understood.
            </p>
          </SectionHead>
          <div className="two-col" data-reveal style={delay(1)}>
            <div>
              <h3>Who we are</h3>
              <p>
                {BRAND.name} works on embedded systems, IoT and the circuits and documentation around them. It is one of
                the three services of {BRAND.umbrella}, a registered business in Ilorin, Kwara State, Nigeria (
                {BRAND.legalName}, {BRAND.registration}). The other two are{" "}
                <a href={SISTER_SERVICES[0].href}>{SISTER_SERVICES[0].name}</a> and{" "}
                <a href={SISTER_SERVICES[1].href}>{SISTER_SERVICES[1].name}</a>.
              </p>
            </div>
            <div>
              <h3>How we think about the work</h3>
              <p>
                A project is only finished when the person who owns it can explain it. That is why a job ends with the
                manuals and walkthrough listed in the quote, why most of the work is delivered remotely by email and
                WhatsApp, and why the public showcase stays anonymised and limited to what is safe to show.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ + CONTACT */}
      <section className="section section-chalk" id="faq" aria-labelledby="faq-title">
        <div className="wrap split">
          <div className="split-head" id="contact" data-reveal>
            <p className="eyebrow">Questions</p>
            <h2 id="faq-title">Answers to what people ask first</h2>
            <p>Still unsure? Tell us what you are trying to build or fix and we will say which service fits.</p>
            <div className="contact-buttons">
              {wa ? (
                <a className="button button-whatsapp" href={wa} target="_blank" rel="noopener noreferrer">
                  Chat on WhatsApp
                  <span className="visually-hidden"> (opens in a new tab)</span>
                </a>
              ) : null}
              <a className="button button-outline" href={`mailto:${CONTACT.hello}?subject=General%20enquiry`}>
                Email us
              </a>
            </div>
            <p className="small">
              For an existing request, write to <a href={`mailto:${CONTACT.support}`}>{CONTACT.support}</a> with your
              reference code. Please never send passwords, banking details or identity numbers by WhatsApp or email.
            </p>
          </div>
          <div className="faq-list" data-reveal style={delay(1)}>
            {faqs.map((faq) => (
              <details key={faq.q}>
                <summary>{faq.q}</summary>
                <p>{faq.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CLOSING */}
      <section className="closing" aria-labelledby="closing-title">
        <div className="wrap closing-row">
          <h2 id="closing-title">Have something to build or fix?</h2>
          <Link className="button button-white" href="/request">
            Start a request
          </Link>
        </div>
      </section>
    </>
  );
}
