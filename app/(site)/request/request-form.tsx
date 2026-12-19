"use client";

import { createClient } from "@supabase/supabase-js";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  CLIENT_LIMITS,
  sendRequest,
  validateFields,
  type FieldErrors,
  type FlowDeps,
  type FormFields,
  type PickedFile,
  type Step,
} from "@/lib/intake/client-flow";
import { COPY } from "@/lib/intake/copy";
import { TurnstileWidget } from "./turnstile-widget";

const DRAFT_KEY = "olu_request_draft";
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const WHATSAPP_DIGITS = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "").replace(/\D/g, "");

type Session = { state: "loading" } | { state: "out" } | { state: "in"; email: string | null };
type Service = { slug: string; name: string };

const emptyFields: FormFields = {
  name: "", email: "", whatsapp: "", description: "", serviceSlug: "", projectSlug: "", source: "",
};

let browserClient: ReturnType<typeof createClient> | null = null;
/** Public, read-only use of the publishable key. No session is stored here. */
function publicClient() {
  if (!browserClient) {
    browserClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
    );
  }
  return browserClient;
}

const flowDeps: FlowDeps = {
  async postJson(url, body) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    let parsed: Record<string, unknown> = {};
    try {
      parsed = (await res.json()) as Record<string, unknown>;
    } catch {
      /* an empty or non-JSON answer is treated as a server problem */
    }
    return { status: res.status, body: parsed };
  },
  async uploadToSignedUrl(path, token, file) {
    const { error } = await publicClient().storage.from("request-files").uploadToSignedUrl(path, token, file);
    return !error;
  },
};

function stepText(step: Step | "waiting" | null): string {
  if (step === "waiting") return COPY.steps.waiting;
  if (!step) return "";
  if (step.kind === "checking") return COPY.steps.checking;
  if (step.kind === "uploading") return COPY.steps.uploading(step.index, step.total);
  return COPY.steps.sending;
}

export function RequestForm() {
  const params = useSearchParams();
  const [session, setSession] = useState<Session>({ state: "loading" });
  const [fields, setFields] = useState<FormFields>(() => ({
    ...emptyFields,
    serviceSlug: params?.get("service") ?? "",
    projectSlug: params?.get("project") ?? "",
  }));
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [projectTitle, setProjectTitle] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [humanProblem, setHumanProblem] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [step, setStep] = useState<Step | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // One start-up pass: who is signed in, restore the saved draft, load choices.
  useEffect(() => {
    let alive = true;
    (async () => {
      let next: Session = { state: "out" };
      try {
        const res = await fetch("/api/requests/session", { cache: "no-store" });
        const data = (await res.json()) as { signedIn?: boolean; email?: string | null };
        if (data.signedIn) next = { state: "in", email: data.email ?? null };
      } catch {
        /* treat as signed out */
      }
      if (!alive) return;
      setSession(next);

      try {
        const saved = sessionStorage.getItem(DRAFT_KEY);
        if (saved) {
          const d = JSON.parse(saved) as Partial<FormFields>;
          setFields((f) => ({
            ...f,
            name: d.name ?? f.name,
            email: d.email ?? f.email,
            whatsapp: d.whatsapp ?? f.whatsapp,
            description: d.description ?? f.description,
            serviceSlug: f.serviceSlug || d.serviceSlug || "",
            projectSlug: f.projectSlug || d.projectSlug || "",
          }));
          sessionStorage.removeItem(DRAFT_KEY);
        }
      } catch {
        /* storage may be unavailable; the draft is a convenience only */
      }

      try {
        const { data } = await publicClient().from("services").select("slug,name").order("sort_order");
        if (alive && Array.isArray(data)) {
          const list = data as unknown as Service[];
          setServices(list);
          // A link such as /request?service=... can name a service that is not on the list
          // (renamed, switched off, not yet added). Fall back to "Not sure yet" instead of
          // sending a slug the server would refuse.
          setFields((f) => (f.serviceSlug && !list.some((x) => x.slug === f.serviceSlug) ? { ...f, serviceSlug: "" } : f));
        }
      } catch {
        /* the choice list is optional */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Show the inspiring project's title when the link names one.
  useEffect(() => {
    const slug = fields.projectSlug;
    if (!slug) return;
    let alive = true;
    (async () => {
      try {
        const { data } = await publicClient().from("projects").select("title").eq("slug", slug).maybeSingle();
        if (alive) setProjectTitle((data as { title?: string } | null)?.title ?? null);
      } catch {
        /* optional */
      }
    })();
    return () => {
      alive = false;
    };
  }, [fields.projectSlug]);

  const signedIn = session.state === "in";
  const set = (k: keyof FormFields) => (e: { target: { value: string } }) =>
    setFields((f) => ({ ...f, [k]: e.target.value }));

  // Keep what the visitor typed while they go and sign in; it is restored on return.
  function saveDraft() {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(fields));
    } catch {
      /* ignore */
    }
  }

  function pickFiles(list: FileList | null) {
    if (!list) return;
    const added: PickedFile[] = Array.from(list).map((f) => ({ name: f.name, size: f.size, type: f.type, blob: f }));
    setFiles((cur) => [...cur, ...added].slice(0, CLIENT_LIMITS.maxFiles + 1));
    if (fileInput.current) fileInput.current.value = "";
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    setFormError(null);
    const found = validateFields(fields, { signedIn, files });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (!token) {
      setFormError(COPY.errors.humanFailed);
      return;
    }

    setSending(true);
    const result = await sendRequest(
      flowDeps,
      { turnstileToken: token, fields, files, signedIn },
      setStep,
    );
    // The token is single use: whatever happened, ask for a fresh one.
    setToken(null);
    setResetSignal((n) => n + 1);
    setStep(null);
    setSending(false);

    if (result.ok) {
      setDone(true);
      setFiles([]);
      setFields(emptyFields);
      return;
    }
    setFormError(result.message);
    if (result.resetFiles) setFiles([]);
  }

  if (done) {
    return (
      <section role="status" className="mt-8 rounded-lg border border-neutral-300 p-5 dark:border-neutral-700">
        <h2 className="text-lg font-semibold">{COPY.done.title}</h2>
        <p className="mt-2">{COPY.done.body}</p>
        <button
          type="button"
          className="mt-4 rounded-md border border-neutral-400 px-4 py-2 text-sm"
          onClick={() => setDone(false)}
        >
          {COPY.done.again}
        </button>
      </section>
    );
  }

  const input =
    "mt-1 block w-full rounded-md border border-neutral-400 bg-transparent px-3 py-2 text-base";
  const label = "block text-sm font-medium";
  const hint = "mt-1 text-sm text-neutral-600 dark:text-neutral-400";
  const bad = "mt-1 text-sm text-red-700 dark:text-red-400";
  const statusText = sending ? stepText(step) : !token && !humanProblem ? stepText("waiting") : "";

  return (
    <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
      {fields.projectSlug && projectTitle && (
        <p className="rounded-md border border-neutral-300 p-3 text-sm dark:border-neutral-700">
          {COPY.fields.inspired} <strong>{projectTitle}</strong>
        </p>
      )}

      <div>
        <label htmlFor="name" className={label}>{COPY.fields.name}</label>
        <input id="name" name="name" autoComplete="name" maxLength={CLIENT_LIMITS.nameMax} className={input}
          value={fields.name} onChange={set("name")} aria-invalid={!!errors.name} aria-describedby={errors.name ? "name-err" : undefined} />
        {errors.name && <p id="name-err" className={bad}>{errors.name}</p>}
      </div>

      {signedIn ? (
        <p className="text-sm">
          {COPY.fields.emailSignedIn} <strong>{session.state === "in" ? session.email : ""}</strong>
        </p>
      ) : (
        <div>
          <label htmlFor="email" className={label}>{COPY.fields.email}</label>
          <input id="email" name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} className={input}
            value={fields.email} onChange={set("email")} aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-err" : undefined} />
          {errors.email && <p id="email-err" className={bad}>{errors.email}</p>}
        </div>
      )}

      <div>
        <label htmlFor="whatsapp" className={label}>{COPY.fields.whatsapp}</label>
        <input id="whatsapp" name="whatsapp" type="tel" autoComplete="tel" inputMode="tel" className={input}
          value={fields.whatsapp} onChange={set("whatsapp")} aria-invalid={!!errors.whatsapp} aria-describedby="wa-hint wa-err" />
        <p id="wa-hint" className={hint}>{COPY.fields.whatsappHint}</p>
        {errors.whatsapp && <p id="wa-err" className={bad}>{errors.whatsapp}</p>}
      </div>

      {services.length > 0 && (
        <div>
          <label htmlFor="service" className={label}>{COPY.fields.service}</label>
          <select id="service" name="service" className={input} value={fields.serviceSlug} onChange={set("serviceSlug")}>
            <option value="">{COPY.fields.serviceAny}</option>
            {services.map((s) => (
              <option key={s.slug} value={s.slug}>{s.name}</option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label htmlFor="description" className={label}>{COPY.fields.description}</label>
        <textarea id="description" name="description" rows={6} maxLength={CLIENT_LIMITS.descriptionMax} className={input}
          value={fields.description} onChange={set("description")} aria-invalid={!!errors.description} aria-describedby="desc-hint desc-err" />
        <p id="desc-hint" className={hint}>{COPY.fields.descriptionHint}</p>
        {errors.description && <p id="desc-err" className={bad}>{errors.description}</p>}
      </div>

      <fieldset className="rounded-md border border-neutral-300 p-4 dark:border-neutral-700">
        <legend className="px-1 text-sm font-medium">{COPY.files.heading}</legend>
        {session.state === "loading" ? null : signedIn ? (
          <>
            <p className={hint}>{COPY.files.hint}</p>
            <input ref={fileInput} type="file" multiple accept={CLIENT_LIMITS.types.join(",")} className="mt-2 block w-full text-sm"
              onChange={(e) => pickFiles(e.target.files)} aria-label={COPY.files.heading} />
            {files.length > 0 && (
              <ul className="mt-3 space-y-2">
                {files.map((f, i) => (
                  <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-3 text-sm">
                    <span className="truncate">{f.name}</span>
                    <button type="button" className="shrink-0 underline" onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}>
                      {COPY.files.remove}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {errors.files && <p className={bad}>{errors.files}</p>}
          </>
        ) : (
          <div className="space-y-3">
            <p className="text-sm">{COPY.files.signInPrompt}</p>
            <a href="/login?next=/request" onClick={saveDraft}
              className="inline-block rounded-md border border-neutral-500 px-4 py-2 text-sm font-medium">
              {COPY.files.signIn}
            </a>
            {WHATSAPP_DIGITS && (
              <p className={hint}>
                {COPY.files.orWhatsApp}{" "}
                <a className="underline" href={`https://wa.me/${WHATSAPP_DIGITS}`} rel="noopener noreferrer" target="_blank">
                  {COPY.whatsAppButton}
                </a>
              </p>
            )}
          </div>
        )}
      </fieldset>

      {SITE_KEY ? (
        <TurnstileWidget siteKey={SITE_KEY} onToken={setToken} onProblem={() => setHumanProblem(true)} resetSignal={resetSignal} />
      ) : (
        <p className={bad}>Verification is not configured (NEXT_PUBLIC_TURNSTILE_SITE_KEY is missing).</p>
      )}

      <p className={hint}>
        {COPY.consentNotice} <a className="underline" href="/schedule#privacy">{COPY.privacyLink}</a>
      </p>

      <div aria-live="polite" className="min-h-6 text-sm">{statusText}</div>
      {humanProblem && !token && (
        <p role="alert" className={bad}>{COPY.errors.humanFailed}</p>
      )}
      {formError && (
        <p role="alert" className="rounded-md border border-red-700 p-3 text-sm text-red-800 dark:text-red-300">
          {formError}
          {WHATSAPP_DIGITS && (
            <>
              {" "}
              <a className="underline" href={`https://wa.me/${WHATSAPP_DIGITS}`} rel="noopener noreferrer" target="_blank">
                {COPY.whatsAppButton}
              </a>
            </>
          )}
        </p>
      )}

      <button type="submit" disabled={sending || !token}
        className="w-full rounded-md bg-neutral-900 px-4 py-3 text-base font-semibold text-white disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-900">
        {COPY.submit}
      </button>
    </form>
  );
}
