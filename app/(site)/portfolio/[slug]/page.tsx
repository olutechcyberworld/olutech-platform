import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getProject, heroOf, type PublicMedia, type PublicProject } from "@/lib/site/projects";
import { whatsappLink } from "@/lib/site/config";
import { PrimaryLink, Section } from "../../_components/ui";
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
  const contain = m.kind === "diagram";
  return (
    <figure>
      <div
        className={`relative w-full overflow-hidden rounded-md ${contain ? "aspect-[4/3] border border-line bg-white" : "bg-mint"} ${
          wide ? "aspect-video" : contain ? "" : "aspect-[4/3]"
        }`}
      >
        <Image
          src={m.imageUrl}
          alt={m.alt}
          fill
          unoptimized
          sizes={wide ? "(min-width: 1024px) 64rem, 100vw" : "(min-width: 640px) 32rem, 100vw"}
          className={contain ? "object-contain" : "object-cover"}
        />
      </div>
      {m.kind === "simulation" || m.caption ? (
        <figcaption className="mt-2 text-sm text-muted">
          {m.kind === "simulation" ? <strong className="font-semibold text-ink">Simulation, not the physical hardware. </strong> : null}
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

  return (
    <main>
      <Section>
        <p className="text-sm">
          <Link href="/portfolio" className="font-medium text-brand-deep underline">
            Portfolio
          </Link>
        </p>
        <h1 className="mt-3 max-w-3xl font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
          {p.title}
        </h1>
        {p.tags.length > 0 || p.serviceName ? (
          <p className="mt-3 text-muted">
            {[p.serviceName, ...p.tags].filter(Boolean).join(", ")}
          </p>
        ) : null}

        <div className="mt-8 max-w-4xl">
          {video?.youtubeId ? (
            <VideoFacade videoId={video.youtubeId} posterUrl={video.imageUrl} title={p.title} />
          ) : hero ? (
            <Figure m={hero} wide />
          ) : null}
        </div>

        <div className="mt-10 grid max-w-4xl gap-8 sm:grid-cols-2">
          {p.problem ? (
            <div>
              <h2 className="font-display text-xl font-semibold tracking-tight">The problem</h2>
              <p className="mt-2 leading-relaxed">{p.problem}</p>
            </div>
          ) : null}
          <div className={p.problem ? undefined : "sm:col-span-2"}>
            <h2 className="font-display text-xl font-semibold tracking-tight">The outcome</h2>
            <p className="mt-2 leading-relaxed">{p.outcome}</p>
          </div>
        </div>
      </Section>

      {diagrams.length > 0 ? (
        <Section title="How it fits together" tint>
          <div className="grid max-w-4xl gap-6">
            {diagrams.map((m, i) => (
              <Figure key={i} m={m} wide />
            ))}
          </div>
        </Section>
      ) : null}

      {gallery.length > 0 ? (
        <Section title="Photos">
          <div className="grid max-w-4xl gap-6 sm:grid-cols-2">
            {gallery.map((m, i) => (
              <Figure key={i} m={m} />
            ))}
          </div>
        </Section>
      ) : null}

      <Section tint>
        <h2 className="font-display text-2xl font-semibold tracking-tight">Want something like this?</h2>
        <p className="mt-2 max-w-prose">
          This is an anonymised showcase. Source code, full schematics and client details are not published.
          Tell us what you need and we will explain how we would approach it.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <PrimaryLink href={`/request?project=${encodeURIComponent(p.slug)}`}>Request something similar</PrimaryLink>
          {wa ? (
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center rounded-md border-2 border-brand-deep px-5 py-2.5 text-base font-semibold text-brand-deep hover:bg-mint"
            >
              Chat on WhatsApp
            </a>
          ) : null}
        </div>
      </Section>
    </main>
  );
}

async function ProjectLoader({ params }: { params: PageProps<"/portfolio/[slug]">["params"] }) {
  const { slug } = await params;
  const result = await getProject(slug);
  if (!result.ok) {
    return (
      <main>
        <Section>
          <p className="max-w-prose">This project could not be loaded just now. Please try again in a few minutes.</p>
          <p className="mt-4">
            <Link href="/portfolio" className="font-medium text-brand-deep underline">
              Back to the portfolio
            </Link>
          </p>
        </Section>
      </main>
    );
  }
  if (!result.project) notFound();
  return <ProjectBody p={result.project} />;
}

export default function ProjectPage(props: PageProps<"/portfolio/[slug]">) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-5xl px-5 py-12 text-muted">Loading...</main>}>
      <ProjectLoader params={props.params} />
    </Suspense>
  );
}
