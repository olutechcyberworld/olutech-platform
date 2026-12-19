import type { IconName } from "@/lib/site/catalogue";

type Glyph = IconName | "remote" | "hybrid" | "caution" | "honest";

const common = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  viewBox: "0 0 24 24",
  "aria-hidden": true,
};

/** Line icons in the same hand as the master landing page. Decorative: always aria-hidden. */
export function Icon({ name, size = 28 }: { name: Glyph; size?: number }) {
  const p = { ...common, width: size, height: size };
  switch (name) {
    case "firmware": // a chip with pins
      return (
        <svg {...p}>
          <rect x="7" y="7" width="10" height="10" rx="1.5" />
          <path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4" />
        </svg>
      );
    case "circuits": // a traced circuit
      return (
        <svg {...p}>
          <circle cx="5" cy="6" r="1.8" />
          <circle cx="19" cy="6" r="1.8" />
          <circle cx="12" cy="19" r="1.8" />
          <path d="M6.8 6H12v4.5M17.2 6H12M12 10.5V17.2" />
          <path d="M9.5 10.5h5" />
        </svg>
      );
    case "debugging": // a magnifier over a fault
      return (
        <svg {...p}>
          <circle cx="10.5" cy="10.5" r="6" />
          <path d="m15 15 5 5" />
          <path d="m8.2 8.2 4.6 4.6M12.8 8.2l-4.6 4.6" />
        </svg>
      );
    case "prototyping": // a board with parts
      return (
        <svg {...p}>
          <rect x="3" y="6" width="18" height="12" rx="2" />
          <path d="M7 10h3v4H7zM13 10h4M13 14h4" />
          <path d="M6 18v2M10 18v2M14 18v2M18 18v2" />
        </svg>
      );
    case "remote": // a signal leaving a screen
      return (
        <svg {...p}>
          <rect x="4" y="5" width="16" height="11" rx="2" />
          <path d="M9 20h6M12 16v4" />
          <path d="M9 10.5a4.5 4.5 0 0 1 6 0M10.8 12.4a2 2 0 0 1 2.4 0" />
        </svg>
      );
    case "hybrid": // a parcel
      return (
        <svg {...p}>
          <path d="M12 3 4 7v10l8 4 8-4V7l-8-4Z" />
          <path d="m4 7 8 4 8-4M12 11v10" />
        </svg>
      );
    case "caution": // a warning triangle
      return (
        <svg {...p}>
          <path d="M12 4 3 19h18L12 4Z" />
          <path d="M12 10v4M12 16.8v.2" />
        </svg>
      );
    default: // honest: two people, one line between them
      return (
        <svg {...p}>
          <circle cx="8" cy="12" r="4" />
          <circle cx="16" cy="12" r="4" />
          <path d="M12 6v12" strokeDasharray="2 3" />
        </svg>
      );
  }
}
