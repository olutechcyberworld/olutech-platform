import type { Metadata } from "next";
import { Suspense } from "react";
import { getPublishedProjects } from "@/lib/site/projects";
import { ProjectCard } from "../_components/project-card";
import { PageHero, PrimaryLink, WhatsAppButton } from "../_components/ui";

export const metadata: Metadata = {
  title: "Portfolio",
  description:
    "Anonymised examples of embedded, IoT and edge-AI projects built by Olutech Digital Lab, with the problem each one solved and the outcome.",
  alternates: { canonical: "/portfolio" },
};

async function ProjectGrid() {
  const result = await getPublishedProjects();
  if (!result.ok) {
    return (
      <p className="prose">
        The portfolio could not be loaded just now. Please try again in a few minutes, or tell us about your project on
        the request form.
      </p>
    );
  }
  if (result.projects.length === 0) {
    return (
      <p className="prose">
        We are preparing our showcase. Examples appear here once the people involved have agreed to show them.
        Meanwhile, tell us about your project and we will explain how we would approach it.
      </p>
    );
  }
  return (
    <ul className="project-grid">
      {result.projects.map((p) => (
        <ProjectCard key={p.slug} p={p} />
      ))}
    </ul>
  );
}

export default function PortfolioPage() {
  return (
    <>
      <PageHero
        eyebrow="Portfolio"
        title="Work we have built"
        lede="Anonymised examples. Names, institutions, source code and full schematics are never shown."
      />
      <div className="wrap page-body">
        <Suspense fallback={<p>Loading projects...</p>}>
          <ProjectGrid />
        </Suspense>
        <div className="prose" data-reveal>
          <h2>Want something like this?</h2>
          <p>Describe your project and we will tell you what it needs.</p>
          <div className="actions">
            <PrimaryLink href="/request">Start a request</PrimaryLink>
            <WhatsAppButton />
          </div>
        </div>
      </div>
    </>
  );
}
