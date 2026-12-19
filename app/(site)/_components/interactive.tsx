"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ALL_CATALOGUE_SERVICES, FINDER_JOBS, GROUP_BY_KEY, groupOfSlug } from "@/lib/site/catalogue";

/* ---------- Pause control ----------
   Continuous motion that starts by itself and lasts longer than five seconds needs a
   visible way to stop it (WCAG 2.2.2). The state lives on the .lab wrapper as a
   data-paused attribute, which the stylesheet reads, and a window event tells the
   components that need to react (the typewriter and the buttons). Nothing is stored. */

const MOTION_EVENT = "lab-motion";

function shellElement(): HTMLElement | null {
  return typeof document === "undefined" ? null : document.querySelector<HTMLElement>(".lab");
}
function subscribe(callback: () => void) {
  window.addEventListener(MOTION_EVENT, callback);
  return () => window.removeEventListener(MOTION_EVENT, callback);
}
const readPaused = () => shellElement()?.hasAttribute("data-paused") ?? false;

export function usePaused(): boolean {
  return useSyncExternalStore(subscribe, readPaused, () => false);
}

export function MotionToggle({ className = "" }: { className?: string }) {
  const paused = usePaused();
  const toggle = () => {
    shellElement()?.toggleAttribute("data-paused");
    window.dispatchEvent(new Event(MOTION_EVENT));
  };
  // The label changes between "Pause" and "Play", so aria-pressed is not used as well.
  return (
    <button
      type="button"
      className={`motion-toggle ${className}`.trim()}
      data-paused={paused ? "" : undefined}
      onClick={toggle}
    >
      <span className="motion-glyph" aria-hidden="true" />
      {paused ? "Play animations" : "Pause animations"}
    </button>
  );
}

/* ---------- Typewriter ----------
   Types a phrase, holds it, deletes it, then types the next one. The first phrase is
   rendered in full on the server, so the page reads correctly without JavaScript, for
   visitors who ask for reduced motion (the loop never starts) and while paused (the
   current phrase is shown in full). The animated span is hidden from assistive
   technology; a visually hidden sentence carries the full meaning once. */

export function Typewriter({ prefix, phrases, summary }: { prefix: string; phrases: string[]; summary: string }) {
  const [pos, setPos] = useState({ index: 0, length: phrases[0].length });
  const posRef = useRef(pos);
  const paused = usePaused();

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: ReturnType<typeof setTimeout>;
    let deleting = true;
    const move = (index: number, length: number) => {
      posRef.current = { index, length };
      setPos({ index, length });
    };

    const tick = () => {
      const { index } = posRef.current;
      let { length } = posRef.current;
      if (deleting) {
        length -= 1;
        if (length <= 0) {
          deleting = false;
          move((index + 1) % phrases.length, 0);
          timer = setTimeout(tick, 320);
          return;
        }
        move(index, length);
        timer = setTimeout(tick, 32);
      } else {
        length += 1;
        move(index, length);
        if (length >= phrases[index].length) {
          deleting = true;
          timer = setTimeout(tick, 1900);
          return;
        }
        timer = setTimeout(tick, 62);
      }
    };

    // Resume from whatever is on screen: a full phrase is held, then deleted.
    timer = setTimeout(tick, 2200);
    return () => clearTimeout(timer);
    // phrases is a module constant, so the loop restarts only when the pause state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused]);

  // While paused, or if the loop was stopped mid-word, show the whole current phrase.
  const phrase = phrases[pos.index];
  const text = paused ? phrase : phrase.slice(0, pos.length);

  return (
    <>
      <span className="visually-hidden">{summary}</span>
      <span aria-hidden="true">
        {prefix}
        <span className="typed">
          {" "}
          <span className="typed-text">{text}</span>
          <span className="caret" />
        </span>
      </span>
    </>
  );
}

/* ---------- Flip card ----------
   With a mouse, CSS flips the card on hover and on keyboard focus. On touch screens
   (no hover) each face carries a real button that toggles the flip. The face that is
   turned away is made inert there, so keyboard and screen reader users never reach
   hidden links. Focus moves to the button of the face that has just been shown. */

export function FlipCard({ id, name, front, back }: { id: string; name: string; front: ReactNode; back: ReactNode }) {
  const [flipped, setFlipped] = useState(false);
  const [touch, setTouch] = useState(false);
  const frontButton = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const userToggled = useRef(false);

  useEffect(() => {
    const query = window.matchMedia("(hover: none), (pointer: coarse)");
    const update = () => setTouch(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!userToggled.current) return;
    (flipped ? backButton : frontButton).current?.focus({ preventScroll: true });
  }, [flipped]);

  const toggle = () => {
    userToggled.current = true;
    setFlipped((value) => !value);
  };

  return (
    <div className={`flip-inner${flipped ? " is-flipped" : ""}`}>
      <div className="face face-front" inert={touch && flipped}>
        {front}
        <button
          type="button"
          className="flip-toggle"
          ref={frontButton}
          aria-expanded={flipped}
          aria-controls={`${id}-back`}
          onClick={toggle}
        >
          Tap for details and the link
          <span className="visually-hidden"> about {name}</span>
        </button>
      </div>
      <div className="face face-back" id={`${id}-back`} inert={touch && !flipped}>
        {back}
        <button type="button" className="flip-toggle flip-toggle-back" ref={backButton} onClick={toggle}>
          Back to summary
          <span className="visually-hidden"> for {name}</span>
        </button>
      </div>
    </div>
  );
}

/* ---------- Service finder ----------
   Ten plain-language problems, each pointing at one service. The result names the
   service and opens the request form already set to it. */

export function ServiceFinder() {
  const [selected, setSelected] = useState<number | null>(null);
  const job = selected === null ? null : FINDER_JOBS[selected];
  const service = job ? ALL_CATALOGUE_SERVICES.find((s) => s.slug === job.slug) : undefined;
  const groupKey = job ? groupOfSlug(job.slug) : null;
  const group = groupKey ? GROUP_BY_KEY[groupKey] : null;

  return (
    <div className="finder">
      <fieldset className="finder-options">
        <legend>What do you need help with?</legend>
        <div className="option-list">
          {FINDER_JOBS.map((item, index) => (
            <label className="option" key={item.slug}>
              <input
                type="radio"
                name="job"
                value={item.slug}
                checked={selected === index}
                onChange={() => setSelected(index)}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="finder-result" aria-live="polite">
        {service && group && job ? (
          <>
            <p className="finder-group">{group.title}</p>
            <h3>{service.name}</h3>
            <p>{service.summary}</p>
            <div className="finder-actions">
              <Link className="button" href={`/request?service=${encodeURIComponent(job.slug)}`}>
                Request this service
              </Link>
              <Link className="text-link" href={`/services#${group.key}`}>
                See the details
              </Link>
            </div>
          </>
        ) : (
          <p className="finder-empty">Choose the line that sounds closest and we will name the service.</p>
        )}
      </div>
    </div>
  );
}
