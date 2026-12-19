import Link from "next/link";
import type { ReactNode } from "react";
import { WHATSAPP_GREETING, whatsappLink } from "@/lib/site/config";

/* Small building blocks shared by the public pages. All styling is in lab.css. */

export function PrimaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="button">
      {children}
    </Link>
  );
}

export function SecondaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="button button-outline">
      {children}
    </Link>
  );
}

/** Opens a WhatsApp chat with a prepared message; renders nothing without a number. */
export function WhatsAppButton({
  message = WHATSAPP_GREETING,
  variant = "outline",
}: {
  message?: string;
  variant?: "outline" | "white" | "solid";
}) {
  const href = whatsappLink(message);
  if (!href) return null;
  const cls = variant === "white" ? "button button-white" : variant === "solid" ? "button button-whatsapp" : "button button-outline";
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
      Chat on WhatsApp
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}

/** The drifting green shapes behind a hero. Decorative. */
export function HeroBackdrop() {
  return (
    <div className="hero-bg" aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  );
}

/** Green band that opens every inner page. */
export function PageHero({
  eyebrow,
  title,
  lede,
  children,
}: {
  eyebrow?: string;
  title: string;
  lede?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="page-hero" aria-labelledby="page-title">
      <HeroBackdrop />
      <div className="wrap">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1 id="page-title">{title}</h1>
        {lede ? <p className="lede">{lede}</p> : null}
        {children}
      </div>
    </section>
  );
}

export function SectionHead({
  eyebrow,
  title,
  titleId,
  children,
}: {
  eyebrow?: string;
  title: string;
  titleId: string;
  children?: ReactNode;
}) {
  return (
    <div className="section-head" data-reveal>
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h2 id={titleId}>{title}</h2>
      {children}
    </div>
  );
}

export const delay = (n: number) => ({ ["--d" as string]: `${n * 90}ms` });

export function DraftNotice({ children }: { children: ReactNode }) {
  return (
    <p className="notice" role="note">
      {children}
    </p>
  );
}
