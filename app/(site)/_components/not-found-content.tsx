import { PrimaryLink, SecondaryLink, Section } from "./ui";

export function NotFoundContent() {
  return (
    <Section>
      <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Page not found</h1>
      <p className="mt-4 max-w-prose text-lg text-muted">
        The page may have moved, or a project may no longer be on show. You can go back to the home page, look at
        the portfolio, or tell us what you need.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <PrimaryLink href="/">Home</PrimaryLink>
        <SecondaryLink href="/portfolio">Portfolio</SecondaryLink>
        <SecondaryLink href="/request">Start a request</SecondaryLink>
      </div>
    </Section>
  );
}
