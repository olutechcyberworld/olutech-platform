"use client";

import { useActionState } from "react";
import { startEnrollment, verifyCode, type MfaState } from "./actions";

const input =
  "block w-full max-w-[12rem] rounded-md border border-[#9aa6ae] bg-white px-4 py-3 text-center font-mono text-2xl tracking-[0.35em] text-[#0e1317] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f5fbf]";
const primary =
  "inline-flex min-h-12 items-center justify-center rounded-md bg-[#0e1317] px-6 text-base font-medium text-white transition-colors hover:bg-[#25313a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f5fbf] disabled:opacity-60";

function CodeForm({ factorId, next, state, action, pending }: {
  factorId: string;
  next: string;
  state: MfaState;
  action: (payload: FormData) => void;
  pending: boolean;
}) {
  return (
    <form action={action} className="mt-6">
      <input type="hidden" name="factorId" value={factorId} />
      <input type="hidden" name="next" value={next} />
      <label htmlFor="code" className="block text-sm font-medium text-[#0e1317]">
        6-digit code
      </label>
      <input
        id="code"
        name="code"
        className={`${input} mt-2`}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]*"
        maxLength={7}
        required
        autoFocus
        aria-describedby={state?.error ? "code-error" : undefined}
      />
      {state?.error ? (
        <p id="code-error" role="alert" className="mt-3 border-l-4 border-[#b3261e] bg-[#fbeceb] px-4 py-3 text-sm text-[#7a1913]">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className={`${primary} mt-5`} disabled={pending}>
        {pending ? "Checking..." : "Verify"}
      </button>
    </form>
  );
}

/** Staff who already have an authenticator: just the code. */
export function VerifyPanel({ factorId, next }: { factorId: string; next: string }) {
  const [state, action, pending] = useActionState<MfaState, FormData>(verifyCode, null);
  return <CodeForm factorId={factorId} next={next} state={state} action={action} pending={pending} />;
}

/** First-time set-up: make the authenticator, show the QR code, then check the first code. */
export function EnrollPanel({ next }: { next: string }) {
  const [started, startAction, starting] = useActionState<MfaState, FormData>(startEnrollment, null);
  const [state, verifyAction, pending] = useActionState<MfaState, FormData>(verifyCode, null);
  const enrollment = state?.enrollment ?? started?.enrollment;

  if (!enrollment) {
    return (
      <form action={startAction} className="mt-6">
        {started?.error ? (
          <p role="alert" className="mb-4 border-l-4 border-[#b3261e] bg-[#fbeceb] px-4 py-3 text-sm text-[#7a1913]">
            {started.error}
          </p>
        ) : null}
        <button type="submit" className={primary} disabled={starting}>
          {starting ? "Preparing..." : "Set up my authenticator"}
        </button>
      </form>
    );
  }

  return (
    <div className="mt-6">
      <ol className="list-decimal space-y-3 pl-5 text-base leading-7 text-[#3a464f]">
        <li>Open an authenticator app on your phone and add a new account by scanning this code.</li>
        <li>Enter the 6-digit code the app shows for Olutech Digital Lab.</li>
      </ol>
      {/* A data: image made by Supabase from the secret below. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={enrollment.qr} alt="QR code for your authenticator app" width={180} height={180} className="mt-5 h-[180px] w-[180px] bg-white" />
      <p className="mt-3 text-sm text-[#5a6670]">
        Cannot scan? Enter this key in the app instead:{" "}
        <code className="break-all rounded bg-[#e3e8eb] px-1.5 py-0.5 font-mono text-[#0e1317]">{enrollment.secret}</code>
      </p>
      <CodeForm factorId={enrollment.factorId} next={next} state={state} action={verifyAction} pending={pending} />
    </div>
  );
}
