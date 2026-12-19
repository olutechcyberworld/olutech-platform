import Image from "next/image";
import Link from "next/link";
import { CATALOGUE } from "@/lib/site/catalogue";
import {
  BRAND,
  CONTACT,
  GENERAL_PRIVACY_URL,
  GENERAL_TERMS_URL,
  ROOT_SITE,
  SCHEDULE_PATH,
  SISTER_SERVICES,
  whatsappLink,
} from "@/lib/site/config";
import { MotionToggle } from "./interactive";

export function SiteFooter() {
  const wa = whatsappLink("Hello Olutech, I would like to talk about a project.");
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-grid">
          <div className="footer-brand">
            <Image src="/brand/olutech-symbol.webp" alt="" width={627} height={729} />
            <p className="footer-name">{BRAND.name}</p>
            <p className="footer-sub">{BRAND.descriptor}. One of the three services of {BRAND.umbrella}.</p>
          </div>
          <nav aria-label="Lab services">
            <h2 className="footer-title">Services</h2>
            <ul>
              {CATALOGUE.map((g) => (
                <li key={g.key}>
                  <Link href={`/services#${g.key}`}>{g.title}</Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Information">
            <h2 className="footer-title">Information</h2>
            <ul>
              <li>
                <Link href="/how-we-work">How we work</Link>
              </li>
              <li>
                <Link href={`${SCHEDULE_PATH}#privacy`}>Lab privacy schedule</Link>
              </li>
              <li>
                <Link href={`${SCHEDULE_PATH}#service-terms`}>Lab service terms</Link>
              </li>
              <li>
                <a href={GENERAL_PRIVACY_URL}>Privacy Notice</a>
              </li>
              <li>
                <a href={GENERAL_TERMS_URL}>Terms of Use</a>
              </li>
            </ul>
          </nav>
          <div>
            <h2 className="footer-title">Contact</h2>
            <ul>
              {wa ? (
                <li>
                  <a href={wa} target="_blank" rel="noopener noreferrer">
                    Chat on WhatsApp<span className="visually-hidden"> (opens in a new tab)</span>
                  </a>
                </li>
              ) : null}
              <li>
                <a href={`mailto:${CONTACT.hello}`}>{CONTACT.hello}</a>
              </li>
              <li>
                <a href={`mailto:${CONTACT.support}`}>{CONTACT.support}</a>
              </li>
              <li>{BRAND.address}</li>
            </ul>
            <p className="footer-family">
              Also from {BRAND.umbrella}:{" "}
              {SISTER_SERVICES.map((s, i) => (
                <span key={s.href}>
                  {i > 0 ? ", " : ""}
                  <a href={s.href}>{s.name}</a>
                </span>
              ))}
              . <a href={ROOT_SITE}>All services</a>
            </p>
          </div>
        </div>
        <div className="footer-base">
          <p className="legal-line">
            An independent private service provider, not affiliated with any school, institution or government body.
            The general <a href={GENERAL_TERMS_URL}>Terms of Use</a> apply together with the{" "}
            <Link href={`${SCHEDULE_PATH}#service-terms`}>Digital Lab service terms</Link>.
          </p>
          <p className="legal-line">
            &copy; 2026 {BRAND.legalName} ({BRAND.registration})
          </p>
          <div className="footer-motion">
            <MotionToggle className="motion-toggle-light" />
          </div>
        </div>
      </div>
    </footer>
  );
}
