import { PageHero, PrimaryLink, SecondaryLink } from "./ui";

export function NotFoundContent() {
  return (
    <>
      <PageHero
        eyebrow="Error 404"
        title="Page not found"
        lede="The page may have moved, or a project may no longer be on show."
      />
      <div className="page-body">
        <div className="prose">
          <p>You can go back to the home page, look at the services or the portfolio, or tell us what you need.</p>
          <div className="center-actions">
            <PrimaryLink href="/">Go to the home page</PrimaryLink>
            <SecondaryLink href="/services">See the services</SecondaryLink>
            <SecondaryLink href="/request">Start a request</SecondaryLink>
          </div>
        </div>
      </div>
    </>
  );
}
