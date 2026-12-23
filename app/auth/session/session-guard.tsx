"use client";

import { useActionState, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { decide } from "@/lib/auth/session-timing";
import { endSession, renewSession, type RenewState } from "./actions";

/*
 * The staff session's manners. Mounted once in the admin layout.
 *
 *  - Idle: after 14 minutes with no activity on this page, a dialog asks "Are you still
 *    there?" with a countdown. Answering keeps the session; the countdown reaching zero
 *    (15 minutes idle) ends it. Activity is reported to the server at most every 30
 *    seconds so the server's own idle limit agrees.
 *  - Total: a session lasts one hour. Ten minutes before that, a dialog asks for a code
 *    from the authenticator; a correct code starts a new hour. Nobody is signed out
 *    without having been asked first.
 *
 * The times come from the server (GET /auth/session), so a wrong clock on the laptop
 * changes nothing, and they are re-read when another tab may have changed them. The
 * server enforces the same limits whatever this component does.
 */

type Clock = {
  now: number;
  started: number;
  seen: number;
  idleSeconds: number;
  idleWarnSeconds: number;
  absoluteSeconds: number;
  stepUpLeadSeconds: number;
};
type Mode = "none" | "idle" | "stepup";

const REPORT_EVERY_MS = 30_000;
const RESYNC_EVERY_MS = 5 * 60_000;

const button =
  "inline-flex min-h-11 items-center justify-center rounded-md px-5 text-base font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f5fbf]";

function mmss(total: number): string {
  const s = Math.max(0, Math.ceil(total));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function SessionGuard() {
  const [mode, setMode] = useState<Mode>("none");
  const [left, setLeft] = useState(0);
  const [, startTransition] = useTransition();
  const [renew, renewAction, renewing] = useActionState<RenewState, FormData>(renewSession, null);

  const clock = useRef<Clock | null>(null);
  const skew = useRef(0); // server clock minus this device's clock, in ms
  const lastActivity = useRef(0); // set when the page mounts
  const lastReport = useRef(0);
  const modeRef = useRef<Mode>("none");
  const dialog = useRef<HTMLDialogElement>(null);
  const handledRenew = useRef<RenewState>(null);
  const idleChecked = useRef(false);
  const stopped = useRef(false);

  const finish = useCallback(() => startTransition(() => void endSession()), []);

  const adopt = useCallback((c: Clock) => {
    clock.current = c;
    skew.current = c.now * 1000 - Date.now();
  }, []);

  /** Reads (GET) or reports activity (POST); a 401 means the server has already ended the session. */
  const talk = useCallback(
    async (method: "GET" | "POST") => {
      try {
        const res = await fetch("/auth/session", { method, credentials: "same-origin", cache: "no-store" });
        if (res.status === 403) {
          // Signed in, but not staff (for example a client who opened an admin address):
          // this component has nothing to do and must never sign them out.
          stopped.current = true;
          clock.current = null;
          return false;
        }
        if (res.status === 401) {
          finish();
          return false;
        }
        if (!res.ok) return false; // a network hiccup is not a reason to sign anyone out
        const body = (await res.json()) as { state: string; clock?: Clock };
        if (body.state === "ok" && body.clock) {
          adopt(body.clock);
          return true;
        }
      } catch {
        /* offline: keep the last known times */
      }
      return false;
    },
    [adopt, finish],
  );

  // Initial read, a periodic re-read, and the activity listeners.
  useEffect(() => {
    lastActivity.current = Date.now();
    void talk("GET");
    const resync = setInterval(() => {
      if (!stopped.current) void talk("GET");
    }, RESYNC_EVERY_MS);

    const onActivity = () => {
      // While "Are you still there?" is showing, only its button counts, so a stray
      // mouse movement cannot dismiss the question.
      if (modeRef.current === "idle" || stopped.current) return;
      const now = Date.now();
      lastActivity.current = now;
      if (now - lastReport.current >= REPORT_EVERY_MS) {
        lastReport.current = now;
        void talk("POST");
      }
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
    for (const e of events) window.addEventListener(e, onActivity, { passive: true });
    return () => {
      clearInterval(resync);
      for (const e of events) window.removeEventListener(e, onActivity);
    };
  }, [talk]);

  // One tick a second, working from the deadlines (so a sleeping laptop catches up at once).
  useEffect(() => {
    let checking = false;
    const tick = () => {
      const c = clock.current;
      if (!c || stopped.current) return;
      const serverNow = (Date.now() + skew.current) / 1000;
      const idleFor = (Date.now() - lastActivity.current) / 1000;
      const decision = decide(c, serverNow, idleFor);

      let next: Mode = "none";
      let remaining = 0;
      if (decision.kind === "end") return finish();
      if (decision.kind === "stepup") {
        next = "stepup";
        remaining = decision.remaining;
      } else if (decision.kind === "warn") {
        // Another tab may have been used since: ask the server once before bothering
        // anyone, and show nothing until the answer is in.
        if (modeRef.current !== "idle" && !idleChecked.current) {
          if (!checking) {
            checking = true;
            void talk("GET").then(() => {
              checking = false;
              idleChecked.current = true;
              const fresh = clock.current;
              if (fresh && fresh.now - fresh.seen < fresh.idleWarnSeconds - 5) {
                lastActivity.current = Date.now() - (fresh.now - fresh.seen) * 1000;
                idleChecked.current = false;
              }
            });
          }
          return;
        }
        next = "idle";
        remaining = decision.remaining;
      } else {
        idleChecked.current = false;
      }
      modeRef.current = next;
      setMode(next);
      setLeft(remaining);
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [finish, talk]);

  // Show or hide the native dialog.
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (mode === "none") {
      if (d.open) d.close();
    } else if (!d.open) {
      d.showModal();
    }
  }, [mode]);

  // A correct code started a new hour: read the new times and close the dialog.
  useEffect(() => {
    if (!renew || handledRenew.current === renew) return;
    handledRenew.current = renew;
    if (renew.ended) finish();
    if (renew.ok) {
      // The next tick sees the new hour and closes the dialog.
      lastActivity.current = Date.now();
      void talk("GET");
    }
  }, [renew, finish, talk]);

  const stillHere = () => {
    lastActivity.current = Date.now();
    lastReport.current = Date.now();
    modeRef.current = "none";
    setMode("none");
    void talk("POST");
  };

  return (
    <dialog
      ref={dialog}
      role="alertdialog"
      aria-labelledby="session-title"
      aria-describedby="session-text"
      onCancel={(e) => e.preventDefault()}
      className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-lg border border-[#9aa6ae] bg-white p-6 text-[#0e1317] shadow-xl backdrop:bg-black/50"
    >
      {mode === "none" ? null : mode === "stepup" ? (
        <form action={renewAction}>
          <h2 id="session-title" className="text-xl font-semibold">
            Confirm it is still you
          </h2>
          <p id="session-text" className="mt-2 text-base leading-6 text-[#3a464f]">
            This session ends in <span className="font-mono font-semibold">{mmss(left)}</span>. Enter the 6-digit code
            from your authenticator app to keep working for another hour.
          </p>
          <label htmlFor="renew-code" className="mt-4 block text-sm font-medium">
            6-digit code
          </label>
          <input
            id="renew-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]*"
            maxLength={7}
            required
            className="mt-1 block w-44 rounded-md border border-[#9aa6ae] bg-white px-3 py-2 text-center font-mono text-2xl tracking-[0.3em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f5fbf]"
          />
          {renew?.error ? (
            <p role="alert" className="mt-3 border-l-4 border-[#b3261e] bg-[#fbeceb] px-3 py-2 text-sm text-[#7a1913]">
              {renew.error}
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="submit" className={`${button} bg-[#0e1317] text-white hover:bg-[#25313a]`} disabled={renewing}>
              {renewing ? "Checking..." : "Continue"}
            </button>
            <button type="button" className={`${button} border border-[#9aa6ae] hover:bg-[#eef1f3]`} onClick={finish}>
              Sign out now
            </button>
          </div>
        </form>
      ) : (
        <div>
          <h2 id="session-title" className="text-xl font-semibold">
            Are you still there?
          </h2>
          <p id="session-text" className="mt-2 text-base leading-6 text-[#3a464f]">
            You have been inactive for a while. For your safety you will be signed out in{" "}
            <span className="font-mono font-semibold">{mmss(left)}</span>.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" className={`${button} bg-[#0e1317] text-white hover:bg-[#25313a]`} onClick={stillHere} autoFocus>
              I am still here
            </button>
            <button type="button" className={`${button} border border-[#9aa6ae] hover:bg-[#eef1f3]`} onClick={finish}>
              Sign out now
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
