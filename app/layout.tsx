import type { Metadata, Viewport } from "next";
import "@fontsource-variable/sora";
import "@fontsource-variable/public-sans";
import "./globals.css";

// The site address only matters for absolute links in previews. A missing or
// malformed value must never break a page, so it falls back to localhost.
function metadataBase(): URL {
  try {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000");
  } catch {
    return new URL("http://localhost:3000");
  }
}

export const metadata: Metadata = {
  metadataBase: metadataBase(),
  title: {
    default: "Olutech Digital Lab | Embedded systems and IoT engineering support",
    template: "%s | Olutech Digital Lab",
  },
  description:
    "Olutech Digital Lab, a service of Olutech DigitalHub, helps individuals, groups and small businesses with embedded and IoT firmware, circuits, debugging and prototypes, and explains the work so you can stand behind it.",
  applicationName: "Olutech Digital Lab",
  openGraph: {
    siteName: "Olutech Digital Lab",
    type: "website",
    locale: "en_NG",
  },
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
