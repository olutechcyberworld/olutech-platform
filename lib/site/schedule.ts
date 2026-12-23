/**
 * The Digital Lab service schedule: the privacy and service-terms wording for
 * this service, written to be read together with the general notices on the
 * master site. Wording is the owner's text of 14 December 2026 (schedule-lab.md),
 * kept verbatim. It is data, not markup, so the page can show it without a
 * markdown parser.
 *
 * LEGAL REVIEW: the schedule is a draft until a qualified person has read it,
 * like the general notices. Set REVIEWED to true once that has happened and the
 * draft notice disappears.
 */

export const SCHEDULE_REVIEWED = false;
export const SCHEDULE_UPDATED = "14 December 2026";

export type ScheduleItem = { lead: string; text: string };
export type ScheduleSection = { id: string; title: string; items: ScheduleItem[] };

export const SCHEDULE: ScheduleSection[] = [
  {
    id: "privacy",
    title: "Privacy",
    items: [
      {
        lead: "Requests.",
        text: "For a quote we collect your name, email address, optional WhatsApp number, description of what you need and the service or project you were viewing. A text-only request needs no account. To attach photos you sign in with Google. Each photo is checked and rebuilt as a new image, removing hidden data such as location and device details, and the original upload is deleted. Only images are accepted.",
      },
      {
        lead: "Tracking.",
        text: "We email you a private tracking link and store only a scrambled form of it. If you did not sign in, the tracking page asks you to confirm your email address.",
      },
      {
        lead: "During your build.",
        text: "We keep the quote, scope, order history, progress notes, shared files and payment records.",
      },
      {
        lead: "Form drafts.",
        text: "What you type may be held in your browser tab while you sign in, and is cleared when you close the tab.",
      },
      {
        lead: "Retention.",
        text: "A request that does not become an order is closed and deleted after 7 days, unless it is needed for a legal claim, and we email you when that happens. For an order, we keep the record of what was agreed and delivered, including shared files, and your display permission history for 6 years. Upload tickets and anti-abuse counters are deleted after 48 hours, and unfinished uploads are cleared hourly. Lab work is not deleted on the short schedule used by our other services.",
      },
      {
        lead: "Public display.",
        text: "We show a finished build only in anonymised form and only with your permission for that order. You may agree, decline or withdraw at any time by writing to support@olutechworld.com. This never affects your service or your access to your work. We record your choice. On withdrawal we remove the public entry, though copies held by browsers may remain until they expire. Videos are hosted on YouTube and load only when a visitor presses play. We never publish your source code, full schematics or identity.",
      },
    ],
  },
  {
    id: "service-terms",
    title: "Service terms",
    items: [
      {
        lead: "Quote and payment.",
        text: "We provide a written quote stating what we will build, fix or document, what you must supply, the price and delivery time. Work starts after you accept and we confirm a 50 percent deposit. The balance is due before handover.",
      },
      { lead: "Changes.", text: "Work outside the agreed scope is quoted before it begins." },
      {
        lead: "Prototypes and safety.",
        text: "Unless the quote says otherwise, we build prototypes for demonstration, learning and evaluation. They are not certified products and are not designed for safety-critical, medical or life-support use. For mains electricity or other hazardous energy, the quote states who installs and tests the system, and applicable safety rules must be followed. We are not responsible for loss caused by use outside the stated purpose, subject to section 10 of the Terms of Use.",
      },
      {
        lead: "Hardware.",
        text: "The quote states who supplies parts, how hardware reaches you and who bears the risk in transit.",
      },
      {
        lead: "Handover and defects.",
        text: "We provide the manuals and walkthrough listed in the quote. We correct, without charge, a defect in our work reported within 14 days after delivery. Further help is quoted. This does not limit your rights under consumer protection law.",
      },
      {
        lead: "Ownership and honest use.",
        text: "Section 9 of the Terms of Use applies. We identify third-party and open-source components, which remain under their licences. We state what we built and handed over. If your project is for an institution or sponsor, you must follow its rules on outside help and describe truthfully who did what.",
      },
    ],
  },
];
