"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ALL_CATALOGUE_SERVICES, FINDER_JOBS, GROUP_BY_KEY, groupOfSlug } from "@/lib/site/catalogue";

/* ---------- Typewriter ----------
   Types a phrase, holds it, deletes it, then types the next one. The first phrase is
   rendered in full on the server, so the page reads correctly without JavaScript and
   for visitors who ask for reduced motion (the loop never starts). The animated span is
   hidden from assistive technology; a visually hidden sentence carries the full meaning
   once. */

export function Typewriter({ prefix, phrases, summary }: { prefix: string; phrases: string[]; summary: string }) {
  const [text, setText] = useState(phrases[0]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: ReturnType<typeof setTimeout>;
    let index = 0;
    let length = phrases[0].length;
    let deleting = true;

    const tick = () => {
      const phrase = phrases[index];
      if (deleting) {
        length -= 1;
        setText(phrase.slice(0, Math.max(length, 0)));
        if (length <= 0) {
          deleting = false;
          index = (index + 1) % phrases.length;
          timer = setTimeout(tick, 320);
          return;
        }
        timer = setTimeout(tick, 32);
      } else {
        length += 1;
        setText(phrase.slice(0, length));
        if (length >= phrase.length) {
          deleting = true;
          timer = setTimeout(tick, 1900);
          return;
        }
        timer = setTimeout(tick, 62);
      }
    };

    timer = setTimeout(tick, 2200);
    return () => clearTimeout(timer);
  }, [phrases]);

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
