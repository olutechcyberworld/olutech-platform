"use client";

import { useEffect } from "react";

/*
 * Page-level motion, as on the master landing page: a scroll progress bar, a header
 * state once the page is scrolled, and scroll reveals. Everything is skipped when the
 * visitor asks for reduced motion, so the page then renders fully visible and still.
 *
 * One difference from the landing page: this component lives in the shared layout, and
 * some content (the services list, the portfolio) streams in after the first paint, so
 * a MutationObserver picks up [data-reveal] elements that appear later. Without it an
 * element that arrives late would stay invisible.
 */

export function MotionEffects() {
  useEffect(() => {
    const shell = document.querySelector<HTMLElement>(".lab");
    const header = document.querySelector<HTMLElement>(".site-header");
    const bar = document.querySelector<HTMLElement>(".progress-bar");
    const content = document.getElementById("content");
    const root = document.documentElement;

    let frame = 0;
    const update = () => {
      frame = 0;
      const max = root.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(window.scrollY / max, 1) : 0;
      if (bar) bar.style.transform = `scaleX(${ratio})`;
      header?.classList.toggle("is-scrolled", window.scrollY > 8);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let io: IntersectionObserver | undefined;
    let mo: MutationObserver | undefined;
    if (!reduce && shell && "IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          }
        },
        { rootMargin: "0px 0px -12% 0px", threshold: 0.08 },
      );
      io = observer;
      const watch = (scope: ParentNode) => {
        scope.querySelectorAll<HTMLElement>("[data-reveal]:not(.is-visible)").forEach((el) => observer.observe(el));
      };
      shell.classList.add("motion-ready");
      watch(document);

      mo = new MutationObserver((records) => {
        for (const record of records) {
          record.addedNodes.forEach((node) => {
            if (!(node instanceof HTMLElement)) return;
            if (node.matches("[data-reveal]") && !node.classList.contains("is-visible")) observer.observe(node);
            watch(node);
          });
        }
      });
      mo.observe(content ?? document.body, { childList: true, subtree: true });
    }

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
      io?.disconnect();
      mo?.disconnect();
      shell?.classList.remove("motion-ready");
    };
  }, []);

  return (
    <div className="progress" aria-hidden="true">
      <div className="progress-bar" />
    </div>
  );
}
