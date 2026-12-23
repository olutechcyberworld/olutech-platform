import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CATALOGUE, groupOfSlug } from "@/lib/site/catalogue";
import { formatStartingPrice, getServices, type PublicService } from "@/lib/site/services";
import { Icon } from "../_components/icons";
import { PageHero, PrimaryLink, SecondaryLink, WhatsAppButton } from "../_components/ui";

export const metadata: Metadata = {
  title: "Services",
  description:
    "Firmware, sensor and cloud integration, circuit design, debugging, prototypes and project walkthroughs. Four kinds of help, most of it delivered remotely.",
  alternates: { canonical: "/services" },
};

type Item = {
  slug: string;
  name: string;
  summary: string;
  note: string | null;
  /** True when the service is in the database, so the request form can be preset to it. */
  requestable: boolean;
  price: string | null;
  days: number | null;
};

function money(s: PublicService | undefined): string | null {
  return s ? formatStartingPrice(s.startingPriceMinor, s.currency) : null;
}

function ServiceRow({ item, kind }: { item: Item; kind: string }) {
  const href = item.requestable ? `/request?service=${encodeURIComponent(item.slug)}` : "/request";
  return (
    <li className="svc">
      <div>
        <h3>{item.name}</h3>
        <p>{item.summary}</p>
        {item.note ? <p className="svc-need">{item.note}</p> : null}
        <p className="svc-meta">
          {item.price ? `From ${item.price}` : "The price depends on the scope"}
          {item.days ? `. About ${item.days} days.` : ". Delivery time is stated in the quote."}
        </p>
      </div>
      <Link className="button button-outline" href={href} data-kind={kind}>
        Request this
        <span className="visually-hidden">: {item.name}</span>
      </Link>
    </li>
  );
}

async function ServiceGroups() {
  const result = await getServices();
  const live = result.ok ? result.services : [];
  const bySlug = new Map(live.map((s) => [s.slug, s]));

  const groups = CATALOGUE.map((g) => ({
    g,
    items: g.services.map<Item>((cs) => {
      const db = bySlug.get(cs.slug);
      return {
        slug: cs.slug,
        name: db?.name ?? cs.name,
        summary: db?.summary ?? cs.summary,
        note: db ? (db.description ?? null) : cs.note,
        requestable: Boolean(db),
        price: money(db),
        days: db?.deliveryDays ?? null,
      };
    }),
  }));
  // Anything switched on in the database that the catalogue does not know about.
  const extras: Item[] = live
    .filter((s) => groupOfSlug(s.slug) === null)
    .map((s) => ({
      slug: s.slug,
      name: s.name,
      summary: s.summary,
      note: s.description,
      requestable: true,
      price: money(s),
      days: s.deliveryDays,
    }));

  return (
    <>
      {!result.ok ? (
        <p className="notice">
          Live prices could not be loaded just now, so they are not shown. You can still start a request and we will
          quote.
        </p>
      ) : null}
      {groups.map(({ g, items }) => (
        <section key={g.key} className="group" id={g.key} data-kind={g.key} aria-labelledby={`${g.key}-title`}>
          <div className="group-head" data-reveal>
            <span className="face-icon">
              <Icon name={g.key} />
            </span>
            <div>
              <h2 id={`${g.key}-title`}>{g.title}</h2>
              <span className="mode-pill">{g.modeLine}</span>
              <p>{g.description}</p>
            </div>
          </div>
          <ul className="svc-list">
            {items.map((item) => (
              <ServiceRow key={item.slug} item={item} kind={g.key} />
            ))}
          </ul>
        </section>
      ))}
      {extras.length > 0 ? (
        <section className="group" id="more" aria-labelledby="more-title">
          <div className="group-head">
            <div>
              <h2 id="more-title">More services</h2>
            </div>
          </div>
          <ul className="svc-list">
            {extras.map((item) => (
              <ServiceRow key={item.slug} item={item} kind="firmware" />
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

export default function ServicesPage() {
  return (
    <>
      <PageHero
        eyebrow="Services"
        title="What the lab can do for you"
        lede="Four kinds of help. Firmware, circuits and debugging are delivered remotely. Prototypes are built by arrangement, in milestones."
      >
        <ul className="toc actions" aria-label="Jump to a group">
          {CATALOGUE.map((g) => (
            <li key={g.key}>
              <a href={`#${g.key}`}>{g.short}</a>
            </li>
          ))}
        </ul>
      </PageHero>

      <div className="wrap page-body">
        <Suspense fallback={<p>Loading the services...</p>}>
          <ServiceGroups />
        </Suspense>
        <div className="prose" data-reveal>
          <h2 id="not-sure">Not sure which one you need?</h2>
          <p>
            Describe the problem in your own words. We will tell you which service fits, what we would need from you and
            what it is likely to involve, before you pay anything.
          </p>
          <div className="actions">
            <PrimaryLink href="/request">Start a request</PrimaryLink>
            <SecondaryLink href="/#how-it-works">How it works</SecondaryLink>
            <WhatsAppButton />
          </div>
        </div>
      </div>
    </>
  );
}
