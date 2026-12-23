"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { NAV } from "@/lib/site/config";

/*
 * One <nav>, one list. Below the breakpoint the list is a native popover opened by
 * the Menu button; at the breakpoint CSS shows the same list inline.
 *
 * Two kinds of item. A page item (Portfolio) is marked aria-current="page" while you
 * are on it. A section item (Services, How it works, About, Questions) is an anchor on
 * the home page: on the home page it scrolls, and a scrollspy marks the section that is
 * in view with aria-current="location"; from any other page it leads home first.
 */

function onPage(pathname: string | null, href: string): boolean {
  if (!pathname || href.includes("#")) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({ pathname, active, onNavigate }: { pathname: string | null; active: string | null; onNavigate?: () => void }) {
  return (
    <nav className="site-nav" aria-label="Main">
      <button className="menu-button" type="button" popoverTarget="site-menu" aria-controls="site-menu">
        Menu
      </button>
      <ul id="site-menu" className="site-menu" popover="auto">
        {NAV.map((item) => {
          const current = item.section
            ? pathname === "/" && active === item.section
              ? "location"
              : undefined
            : onPage(pathname, item.href)
              ? "page"
              : undefined;
          return (
            <li key={item.href}>
              <Link href={item.href} aria-current={current} onClick={onNavigate}>
                {item.label}
              </Link>
            </li>
          );
        })}
        <li className="menu-cta">
          <Link href="/request" onClick={onNavigate}>
            Start a request
          </Link>
        </li>
      </ul>
    </nav>
  );
}

/** Which home-page section is being read: the one that crosses a band near the top of the screen. */
function useScrollSpy(enabled: boolean): string | null {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled || !("IntersectionObserver" in window)) return;
    const ids = NAV.flatMap((n) => (n.section ? [n.section] : []));
    const seen = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) seen.add(e.target.id);
          else seen.delete(e.target.id);
        }
        // Several sections can touch the band at once; take the first in menu order.
        setActive(ids.find((id) => seen.has(id)) ?? null);
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [enabled]);
  return enabled ? active : null;
}

export function SiteNav() {
  const pathname = usePathname();
  const active = useScrollSpy(pathname === "/");
  // A link inside the popover leaves the menu open after a client-side navigation,
  // so close it when a link is followed.
  const close = () => {
    const list = document.getElementById("site-menu");
    if (list && list.matches(":popover-open")) list.hidePopover();
  };
  return <NavList pathname={pathname} active={active} onNavigate={close} />;
}

/** Same markup without any current-item state, shown while the path is being read. */
export function SiteNavFallback() {
  return <NavList pathname={null} active={null} />;
}
