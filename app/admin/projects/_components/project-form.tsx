"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { createProject, updateProject, type FormState } from "@/app/admin/projects/actions";
import { field, flashErr, hint, label, primary } from "@/app/admin/_components/styles";
import { CONSENT_BASES, CONSENT_LABEL } from "@/lib/portfolio/config";

export type ProjectValues = {
  title: string;
  slug: string;
  problem: string;
  outcome: string;
  tags: string;
  serviceId: string;
  consentBasis: string;
  consentNote: string;
};

export const EMPTY_PROJECT: ProjectValues = {
  title: "",
  slug: "",
  problem: "",
  outcome: "",
  tags: "",
  serviceId: "",
  consentBasis: "own_work",
  consentNote: "",
};

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={primary}>
      {pending ? "Saving..." : children}
    </button>
  );
}

function Err({ id, msg }: { id: string; msg?: string }) {
  return msg ? (
    <p id={id} role="alert" className="mt-1 text-xs text-[#7a1913]">
      {msg}
    </p>
  ) : null;
}

export function ProjectForm({
  mode,
  projectId,
  initial,
  services,
}: {
  mode: "create" | "update";
  projectId?: string;
  initial: ProjectValues;
  services: { id: string; name: string }[];
}) {
  const [state, action] = useActionState<FormState, FormData>(mode === "create" ? createProject : updateProject, {});
  const v = { ...initial, ...(state.values ?? {}) } as ProjectValues;
  const fe = state.fieldErrors ?? {};

  return (
    <form action={action} className="mt-4 grid max-w-3xl gap-4" noValidate>
      {projectId ? <input type="hidden" name="id" value={projectId} /> : null}
      {state.error ? (
        <p role="alert" className={flashErr}>
          {state.error}
        </p>
      ) : null}

      <div>
        <label htmlFor="title" className={label}>Title</label>
        <input id="title" name="title" defaultValue={v.title} maxLength={120} required className={field} aria-describedby="title-err" />
        <Err id="title-err" msg={fe.title} />
        <p className={hint}>Shown on the public page. Keep it anonymous: no client or institution names.</p>
      </div>

      <div>
        <label htmlFor="slug" className={label}>Web address</label>
        <input id="slug" name="slug" defaultValue={v.slug} maxLength={80} className={field} placeholder="built from the title if left blank" aria-describedby="slug-err" />
        <Err id="slug-err" msg={fe.slug} />
        <p className={hint}>Lowercase letters, digits and hyphens. It becomes /portfolio/your-address. Changing it later breaks links people already have.</p>
      </div>

      <div>
        <label htmlFor="problem" className={label}>The problem (optional)</label>
        <textarea id="problem" name="problem" defaultValue={v.problem} rows={3} maxLength={1500} className={field} aria-describedby="problem-err" />
        <Err id="problem-err" msg={fe.problem} />
        <p className={hint}>Three or four sentences for the problem and the outcome together. No source code, pin mappings or credentials.</p>
      </div>

      <div>
        <label htmlFor="outcome" className={label}>The outcome</label>
        <textarea id="outcome" name="outcome" defaultValue={v.outcome} rows={4} maxLength={1500} required className={field} aria-describedby="outcome-err" />
        <Err id="outcome-err" msg={fe.outcome} />
      </div>

      <div>
        <label htmlFor="tags" className={label}>Tags</label>
        <input id="tags" name="tags" defaultValue={v.tags} className={field} placeholder="ESP32, IoT, edge AI" aria-describedby="tags-err" />
        <Err id="tags-err" msg={fe.tags} />
        <p className={hint}>Separated by commas, at most 8.</p>
      </div>

      <div>
        <label htmlFor="serviceId" className={label}>Related service (optional)</label>
        <select id="serviceId" name="serviceId" defaultValue={v.serviceId} className={field}>
          <option value="">None</option>
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <fieldset className="grid gap-2">
        <legend className={label}>Why may this be shown?</legend>
        {CONSENT_BASES.map((b) => (
          <label key={b} className="flex items-start gap-2 text-sm">
            <input type="radio" name="consentBasis" value={b} defaultChecked={v.consentBasis === b} className="mt-1" />
            <span>{CONSENT_LABEL[b]}</span>
          </label>
        ))}
        <p className={hint}>Work built through the platform will use the client&rsquo;s consent on the order, once the order system exists.</p>
      </fieldset>

      <div>
        <label htmlFor="consentNote" className={label}>Consent note</label>
        <textarea id="consentNote" name="consentNote" defaultValue={v.consentNote} rows={2} maxLength={1000} className={field} aria-describedby="consentNote-err" />
        <Err id="consentNote-err" msg={fe.consentNote} />
        <p className={hint}>Required for a past client: say how and when they agreed, for example &ldquo;WhatsApp message, 3 Dec 2026&rdquo;.</p>
      </div>

      <div>
        <Submit>{mode === "create" ? "Create project" : "Save changes"}</Submit>
      </div>
    </form>
  );
}
