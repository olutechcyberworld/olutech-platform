import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource/dm-mono/400.css";
import "@fontsource/dm-mono/500.css";
import "../lab.css";
import type { ReactNode } from "react";
import { MotionEffects } from "./motion-effects";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/**
 * The page frame shared by every public page, including the root "not found" page:
 * skip link, scroll effects, header, one <main>, footer. Everything inside .lab is
 * styled by lab.css; nothing outside it is touched.
 */
export function LabShell({ children }: { children: ReactNode }) {
  return (
    <div className="lab">
      <a className="skip-link" href="#content">
        Skip to main content
      </a>
      <MotionEffects />
      {/* Without JavaScript the flip cards cannot flip, so show both faces stacked. */}
      <noscript>
        <style>{`.lab .flip-inner{transform:none!important;display:block}.lab .face{grid-area:auto;backface-visibility:visible;-webkit-backface-visibility:visible;transform:none!important}.lab .face-front{border-radius:1.25rem 1.25rem 0 0}.lab .face-back{border-radius:0 0 1.25rem 1.25rem}.lab .flip-toggle,.lab .flip-hint,.lab .motion-toggle{display:none!important}`}</style>
      </noscript>
      <SiteHeader />
      <main id="content" className="shell-main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
