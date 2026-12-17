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
    default: "Olutech Cyberworld | Embedded systems and IoT project support",
    template: "%s | Olutech Cyberworld",
  },
  description:
    "Olutech Cyberworld helps individuals and groups design, build and document embedded, IoT and edge-AI projects, and explains them so you can stand behind your work.",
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
