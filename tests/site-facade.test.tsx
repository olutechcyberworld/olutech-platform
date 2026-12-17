/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/ban-ts-comment -- loose typing is fine for test doubles */
// @ts-nocheck -- needs dev-only libraries (jsdom, testing-library); see lib/intake/README.md. Skipping the type check keeps `next build` safe without them.
import { test, before, afterEach } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost:3000/portfolio/x", pretendToBeVisual: true });
const w = dom.window as any;
const g = globalThis as any;
for (const k of ["window", "document", "HTMLElement", "Node", "Event", "MouseEvent", "MutationObserver", "getComputedStyle", "SVGElement", "KeyboardEvent"]) {
  Object.defineProperty(g, k, { value: w[k], configurable: true, writable: true });
}
Object.defineProperty(g, "navigator", { value: w.navigator, configurable: true });
g.IS_REACT_ACT_ENVIRONMENT = true;

let render: any, screen: any, fireEvent: any, cleanup: any, VideoFacade: any;
before(async () => {
  ({ render, screen, fireEvent, cleanup } = await import("@testing-library/react"));
  ({ VideoFacade } = await import("@/app/(site)/_components/video-facade"));
});
afterEach(() => cleanup());

const ID = "dQw4w9WgXcQ";

test("nothing from YouTube is loaded until play is pressed", () => {
  const { container } = render(<VideoFacade videoId={ID} posterUrl={null} title="Demo" />);
  assert.equal(container.querySelector("iframe"), null);
  assert.match(container.textContent, /loads it from YouTube/);
  assert.ok(screen.getByRole("button", { name: "Play video: Demo" }));
});

test("pressing play shows one privacy-friendly iframe with a referrer policy", () => {
  const { container } = render(<VideoFacade videoId={ID} posterUrl={null} title="Demo" />);
  fireEvent.click(screen.getByRole("button"));
  const frames = container.querySelectorAll("iframe");
  assert.equal(frames.length, 1);
  const f = frames[0] as HTMLIFrameElement;
  assert.ok(f.src.startsWith(`https://www.youtube-nocookie.com/embed/${ID}`));
  assert.equal(f.getAttribute("referrerpolicy"), "strict-origin-when-cross-origin");
  assert.equal(container.querySelector("button"), null);
});

test("an invalid id renders nothing at all", () => {
  const { container } = render(<VideoFacade videoId={`${ID}"><script>`} posterUrl={null} title="Demo" />);
  assert.equal(container.innerHTML, "");
});
