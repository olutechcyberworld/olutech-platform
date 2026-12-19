"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "@/lib/site/config";

/*
 * One <nav>, one list. Below the breakpoint the list is a native popover opened by
 * the Menu button; at the breakpoint CSS shows the same list inline. The page the
 * visitor is on carries aria-current="page".
 */

function isCurrent(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  return (
    <nav className="site-nav" aria-label="Main">
      <button className="menu-button" type="button" popoverTarget="site-menu" aria-controls="site-menu">
        Menu
      </button>
      <ul id="site-menu" className="site-menu" popover="auto">
        {NAV.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={isCurrent(pathname, item.href) ? "page" : undefined}
              onClick={onNavigate}
            >
              {item.label}
            </Link>
          </li>
        ))}
        <li className="menu-cta">
          <Link href="/request" onClick={onNavigate}>
            Start a request
          </Link>
        </li>
      </ul>
    </nav>
  );
}

export function SiteNav() {
  const pathname = usePathname();
  // A link inside the popover leaves the menu open after a client-side
  // navigation, so close it when a link is followed.
  const close = () => {
    const list = document.getElementById("site-menu");
    if (list && list.matches(":popover-open")) list.hidePopover();
  };
  return <NavList pathname={pathname} onNavigate={close} />;
}

/** Same markup without the current-page state, shown while the path is being read. */
export function SiteNavFallback() {
  return <NavList pathname={null} />;
}
