import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getProject, heroOf, type PublicMedia, type PublicProject } from "@/lib/site/projects";
import { whatsappLink } from "@/lib/site/config";
import { PageHero, PrimaryLink } from "../../_components/ui";
import { VideoFacade } from "../../_components/video-facade";

export async function generateMetadata({ params }: PageProps<"/portfolio/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const result = await getProject(slug);
  if (!result.ok || !result.project) return { title: "Project", robots: { index: false } };
  const p = result.project;
  const hero = heroOf(p);
  return {
    title: p.title,
    description: p.outcome.length > 155 ? `${p.outcome.slice(0, 152).trimEnd()}...` : p.outcome,
    alternates: { canonical: `/portfolio/${p.slug}` },
    openGraph: {
      title: p.title,
      description: p.outcome,
      type: "article",
      ...(hero?.imageUrl ? { images: [{ url: hero.imageUrl }] } : {}),
    },
  };
}

function Figure({ m, wide = false }: { m: PublicMedia; wide?: boolean }) {
  if (!m.imageUrl) return null;
  const diagram = m.kind === "diagram";
  return (
    <figure>
      <div className={`shot${wide ? " shot-wide" : ""}${diagram ? " shot-diagram" : ""}`}>
        <Image
          src={m.imageUrl}
          alt={m.alt}
          fill
          unoptimized
          sizes={wide ? "(min-width: 64em) 64rem, 100vw" : "(min-width: 40em) 32rem, 100vw"}
        />
      </div>
      {m.kind === "simulation" || m.caption ? (
        <figcaption className="cap">
          {m.kind === "simulation" ? <strong>Simulation, not the physical hardware. </strong> : null}
          {m.caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

function ProjectBody({ p }: { p: PublicProject }) {
  const video = p.media.find((m) => m.youtubeId);
  const hero = video ? null : heroOf(p);
  const rest = p.media.filter((m) => m !== hero && m !== video && m.imageUrl);
  const diagrams = rest.filter((m) => m.kind === "diagram");
  const gallery = rest.filter((m) => m.kind !== "diagram");
  const wa = whatsappLink(`Hello Olutech, I saw the "${p.title}" project and would like something similar.`);
  const meta = [p.serviceName, ...p.tags].filter(Boolean).join(", ");

  return (
    <>
      <PageHero eyebrow="Portfolio" title={p.title} lede={meta || undefined}>
        <p className="crumb">
          <Link href="/portfolio">Back to the portfolio</Link>
        </p>
      </PageHero>
      <div className="wrap page-body">
        <div className="project-main">
          <div className="media-wide">
            {video?.youtubeId ? (
              <VideoFacade videoId={video.youtubeId} posterUrl={video.imageUrl} title={p.title} />
            ) : hero ? (
              <Figure m={hero} wide />
            ) : null}
          </div>

          <div className="two-col">
            {p.problem ? (
              <div>
                <h2>The problem</h2>
                <p>{p.problem}</p>
              </div>
            ) : null}
            <div>
              <h2>The outcome</h2>
              <p>{p.outcome}</p>
            </div>
          </div>

          {diagrams.length > 0 ? (
            <div className="media-wide">
              <h2>How it fits together</h2>
              <div className="gallery" style={{ marginBlockStart: "1rem" }}>
                {diagrams.map((m, i) => (
                  <Figure key={i} m={m} wide />
                ))}
              </div>
            </div>
          ) : null}

          {gallery.length > 0 ? (
            <div className="media-wide">
              <h2>Photos</h2>
              <div className="gallery" style={{ marginBlockStart: "1rem" }}>
                {gallery.map((m, i) => (
                  <Figure key={i} m={m} />
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="prose" data-reveal style={{ marginBlockStart: "3rem" }}>
          <h2>Want something like this?</h2>
          <p>
            This is an anonymised showcase. Source code, full schematics and client details are not published. Tell us
            what you need and we will explain how we would approach it.
          </p>
          <div className="actions">
            <PrimaryLink href={`/request?project=${encodeURIComponent(p.slug)}`}>Request something similar</PrimaryLink>
            {wa ? (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="button button-outline">
                Chat on WhatsApp
                <span className="visually-hidden"> (opens in a new tab)</span>
              </a>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}

async function ProjectLoader({ params }: { params: PageProps<"/portfolio/[slug]">["params"] }) {
  const { slug } = await params;
  const result = await getProject(slug);
  if (!result.ok) {
    return (
      <>
        <PageHero title="Project" lede="This project could not be loaded just now. Please try again in a few minutes." />
        <div className="page-body">
          <div className="prose">
            <p>
              <Link href="/portfolio">Back to the portfolio</Link>
            </p>
          </div>
        </div>
      </>
    );
  }
  if (!result.project) notFound();
  return <ProjectBody p={result.project} />;
}

export default function ProjectPage(props: PageProps<"/portfolio/[slug]">) {
  return (
    <Suspense
      fallback={
        <div className="page-body">
          <div className="prose">
            <p>Loading...</p>
          </div>
        </div>
      }
    >
      <ProjectLoader params={props.params} />
    </Suspense>
  );
}
