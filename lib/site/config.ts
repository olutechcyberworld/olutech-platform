/** Wording and links shared by the public pages. */

export const BRAND = {
  /** Public name of this platform. */
  name: "Olutech Digital Lab",
  short: "Digital Lab",
  descriptor: "Engineering & IoT Solutions",
  /** The umbrella business that runs the three services. */
  umbrella: "Olutech DigitalHub",
  legalName: "OLUTECH DIGITALHUB ENTERPRISES",
  registration: "BN 10065354",
  address: "14B, Oke-fomon Area, Ilorin, Kwara State",
} as const;

/**
 * The master site and its general notices, and the two sister services. These
 * are fixed brand addresses, not settings, so they do not move with
 * NEXT_PUBLIC_SITE_URL.
 */
export const ROOT_SITE = "https://olutechworld.com";
export const GENERAL_PRIVACY_URL = `${ROOT_SITE}/privacy`;
export const GENERAL_TERMS_URL = `${ROOT_SITE}/terms`;

export const SISTER_SERVICES = [
  { name: "Olutech Digital Cafe", href: "https://cafe.olutechworld.com" },
  { name: "Olutech Digital Research Desk", href: "https://research.olutechworld.com" },
] as const;

export const CONTACT = {
  hello: "hello@olutechworld.com",
  support: "support@olutechworld.com",
} as const;

/**
 * The menu. An item with a `section` is an anchor on the home page (written /#id so
 * it works from any page: on the home page it scrolls, elsewhere it goes home and
 * then scrolls). An item without one is a page of its own. The section ids must
 * exist on the home page; tests/site-nav.test.ts checks that.
 */
export type NavItem = { href: string; label: string; section?: string };
export const NAV: readonly NavItem[] = [
  { href: "/#services", label: "Services", section: "services" },
  { href: "/#how-it-works", label: "How it works", section: "how-it-works" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/#about", label: "About", section: "about" },
  { href: "/#faq", label: "Questions", section: "faq" },
];

/** Where the privacy and terms wording for this service lives. */
export const SCHEDULE_PATH = "/schedule";

/**
 * WhatsApp chat link with a prepared first message. The number comes from
 * NEXT_PUBLIC_WHATSAPP_NUMBER (international format). Returns null when it is
 * missing or malformed, so pages can hide the button instead of linking to a
 * dead address.
 */
export function whatsappLink(message?: string): string | null {
  const raw = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "";
  const digits = raw.replace(/[^0-9]/g, "");
  if (!/^[0-9]{7,15}$/.test(digits)) return null;
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${digits}${text}`;
}

export const WHATSAPP_GREETING = "Hello Olutech, I would like to talk about a project.";
