/** Wording and links shared by the public pages. */

export const BRAND = {
  name: "Olutech Cyberworld",
  short: "Olutech",
  hub: "Innovation Hub",
} as const;

export const NAV = [
  { href: "/services", label: "Services" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/how-we-work", label: "How we work" },
  { href: "/about", label: "About" },
] as const;

export const FOOTER_LINKS = [
  { href: "/privacy", label: "Privacy notice" },
  { href: "/terms", label: "Terms of service" },
] as const;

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

export const WHATSAPP_GREETING =
  "Hello Olutech, I would like to talk about a project.";

/** Where the draft notices on the privacy and terms pages point. */
export const CONTACT_NOTE =
  "Use the request form or WhatsApp. A contact email will be added once the sending domain is set up.";
