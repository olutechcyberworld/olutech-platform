import Image from "next/image";
import Link from "next/link";
import { heroOf, type PublicProject } from "@/lib/site/projects";

/** One portfolio entry as a card. `level` is the heading level the page needs. */
export function ProjectCard({ p, level = 2 }: { p: PublicProject; level?: 2 | 3 }) {
  const hero = heroOf(p);
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <li data-reveal>
      <Link href={`/portfolio/${p.slug}`} className="project-card">
        <div className="project-shot">
          {hero?.imageUrl ? (
            <Image
              src={hero.imageUrl}
              alt={hero.alt}
              fill
              unoptimized
              sizes="(min-width: 62em) 24rem, (min-width: 40em) 50vw, 100vw"
            />
          ) : null}
        </div>
        <Heading>{p.title}</Heading>
        <p>{p.outcome}</p>
        {p.tags.length > 0 ? (
          <ul className="tag-list">
            {p.tags.slice(0, 4).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        ) : null}
      </Link>
    </li>
  );
}
