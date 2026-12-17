import Link from "next/link";
import type { ReactNode } from "react";
import { WHATSAPP_GREETING, whatsappLink } from "@/lib/site/config";

const base =
  "inline-flex min-h-11 items-center justify-center rounded-md px-5 py-2.5 text-base font-semibold";

export function PrimaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={`${base} bg-brand-deep text-white hover:bg-ink`}>
      {children}
    </Link>
  );
}

export function SecondaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={`${base} border-2 border-brand-deep text-brand-deep hover:bg-mint`}>
      {children}
    </Link>
  );
}

/** Opens a WhatsApp chat with a prepared message; renders nothing without a number. */
export function WhatsAppButton({ message = WHATSAPP_GREETING }: { message?: string }) {
  const href = whatsappLink(message);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${base} border-2 border-brand-deep text-brand-deep hover:bg-mint`}
    >
      Chat on WhatsApp
    </a>
  );
}

export function Section({
  title,
  children,
  tint = false,
  id,
}: {
  title?: string;
  children: ReactNode;
  tint?: boolean;
  id?: string;
}) {
  return (
    <section id={id} className={tint ? "bg-mint" : undefined}>
      <div className="mx-auto w-full max-w-5xl px-5 py-12 sm:py-16">
        {title ? (
          <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
        ) : null}
        <div className={title ? "mt-6" : undefined}>{children}</div>
      </div>
    </section>
  );
}

/** Narrow reading column for text pages. */
export function Prose({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-10 sm:py-14">
      <div className="space-y-5 text-base leading-relaxed [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h3]:mt-6 [&_h3]:font-semibold [&_li]:mt-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6 [&_a]:font-medium [&_a]:text-brand-deep [&_a]:underline">
        {children}
      </div>
    </main>
  );
}

export function PageTitle({ children, lead }: { children: ReactNode; lead?: string }) {
  return (
    <>
      <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
        {children}
      </h1>
      {lead ? <p className="max-w-prose text-lg text-muted">{lead}</p> : null}
    </>
  );
}

/** Shown at the top of pages whose wording still needs a qualified legal review. */
export function DraftNotice() {
  return (
    <div role="note" className="rounded-md border border-line bg-mint p-4 text-sm">
      <strong className="font-semibold">Draft for legal review.</strong> This page describes what the
      platform does today. Items in square brackets are still to be confirmed, and the wording is not
      final until a qualified person has reviewed it.
    </div>
  );
}
