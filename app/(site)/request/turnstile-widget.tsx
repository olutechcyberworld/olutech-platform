"use client";

import { useEffect, useRef } from "react";

type TurnstileApi = {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId?: string): void;
  remove(widgetId?: string): void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

// Must be loaded from exactly this address (Cloudflare asks that it is never proxied or cached).
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const SCRIPT_ID = "cf-turnstile-script";

type Props = {
  siteKey: string;
  /** Called with a fresh single-use token, or null when it expired or was used. */
  onToken: (token: string | null) => void;
  /** Called when the widget cannot load or fails. */
  onProblem: () => void;
  /** Change this number to throw the current token away and get a new one. */
  resetSignal: number;
};

export function TurnstileWidget({ siteKey, onToken, onProblem, resetSignal }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const handlers = useRef({ onToken, onProblem });
  const lastReset = useRef(resetSignal);

  useEffect(() => {
    handlers.current = { onToken, onProblem };
  });

  useEffect(() => {
    if (!document.getElementById(SCRIPT_ID)) {
      const s = document.createElement("script");
      s.id = SCRIPT_ID;
      s.src = SCRIPT_SRC;
      s.async = true;
      s.defer = true;
      s.onerror = () => handlers.current.onProblem();
      document.head.appendChild(s);
    }

    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      const api = window.turnstile;
      if (api && box.current && widgetId.current === null) {
        window.clearInterval(timer);
        widgetId.current = api.render(box.current, {
          sitekey: siteKey,
          action: "request", // the server checks this exact value
          size: "flexible",
          theme: "auto",
          callback: (token: string) => handlers.current.onToken(token),
          "expired-callback": () => handlers.current.onToken(null),
          "timeout-callback": () => handlers.current.onToken(null),
          "error-callback": () => {
            handlers.current.onToken(null);
            handlers.current.onProblem();
          },
        });
      } else if (tries > 150) {
        window.clearInterval(timer);
        handlers.current.onProblem();
      }
    }, 100);

    return () => {
      window.clearInterval(timer);
      if (widgetId.current !== null && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [siteKey]);

  useEffect(() => {
    if (resetSignal === lastReset.current) return;
    lastReset.current = resetSignal;
    if (widgetId.current !== null && window.turnstile) window.turnstile.reset(widgetId.current);
  }, [resetSignal]);

  return <div ref={box} className="min-h-[65px]" />;
}
