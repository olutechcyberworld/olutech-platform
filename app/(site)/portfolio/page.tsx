import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { getPublishedProjects, heroOf, type PublicProject } from "@/lib/site/projects";
import { PageTitle, PrimaryLink, Section, WhatsAppButton } from "../_components/ui";

export const metadata: Metadata = {
  title: "Portfolio",
  description:
    "Anonymised examples of embedded, IoT and edge-AI projects built by Olutech Cyberworld, with the problem each one solved and the outcome.",
};

function ProjectCard({ p }: { p: PublicProject }) {
  const hero = heroOf(p);
  return (
    <li>
      <Link href={`/portfolio/${p.slug}`} className="group block">
        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-md bg-mint">
          {hero?.imageUrl ? (
            <Image
              src={hero.imageUrl}
              alt={hero.alt}
              fill
              unoptimized
              sizes="(min-width: 640px) 32rem, 100vw"
              className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          ) : null}
        </div>
        <h2 className="mt-4 font-display text-xl font-semibold tracking-tight group-hover:text-brand-deep">{p.title}</h2>
        <p className="mt-1 line-clamp-3 max-w-prose text-muted">{p.outcome}</p>
        {p.tags.length > 0 ? (
          <p className="mt-2 text-sm text-muted">{p.tags.slice(0, 4).join(", ")}</p>
        ) : null}
      </Link>
    </li>
  );
}

async function ProjectGrid() {
  const result = await getPublishedProjects();
  if (!result.ok) {
    return (
      <p className="max-w-prose">
        The portfolio could not be loaded just now. Please try again in a few minutes, or tell us about your
        project on the request form.
      </p>
    );
  }
  if (result.projects.length === 0) {
    return (
      <p className="max-w-prose">
        We are preparing our showcase. Examples appear here once the people involved have agreed to show them.
        Meanwhile, tell us about your project and we will explain how we would approach it.
      </p>
    );
  }
  return (
    <ul className="grid gap-x-8 gap-y-10 sm:grid-cols-2">
      {result.projects.map((p) => (
        <ProjectCard key={p.slug} p={p} />
      ))}
    </ul>
  );
}

export default function PortfolioPage() {
  return (
    <main>
      <Section>
        <div className="space-y-4">
          <PageTitle lead="Anonymised examples of what we build. Names, institutions, source code and full schematics are never shown.">
            Portfolio
          </PageTitle>
        </div>
        <div className="mt-10">
          <Suspense fallback={<p className="text-muted">Loading projects...</p>}>
            <ProjectGrid />
          </Suspense>
        </div>
      </Section>
      <Section tint>
        <h2 className="font-display text-2xl font-semibold tracking-tight">Want something like this?</h2>
        <p className="mt-2 max-w-prose">Describe your project and we will tell you what it needs.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <PrimaryLink href="/request">Start a request</PrimaryLink>
          <WhatsAppButton />
        </div>
      </Section>
    </main>
  );
}
