import { COPY } from "@/lib/intake/copy";

/*
 * Browser-side logic of the request page, kept free of React so it can be
 * tested. Keep the limits in step with lib/intake/config.ts (server side).
 */
export const CLIENT_LIMITS = {
  maxFiles: 5,
  maxFileBytes: 10 * 1024 * 1024,
  types: ["image/jpeg", "image/png", "image/webp"],
  descriptionMin: 10,
  descriptionMax: 5000,
  nameMax: 120,
} as const;

export type FormFields = {
  name: string;
  email: string;
  whatsapp: string;
  description: string;
  serviceSlug: string;
  projectSlug: string;
  source?: string;
};

export type PickedFile = { name: string; size: number; type: string; blob: Blob };

export type Step =
  | { kind: "checking" }
  | { kind: "uploading"; index: number; total: number }
  | { kind: "sending" };

export type FlowDeps = {
  postJson(url: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }>;
  uploadToSignedUrl(path: string, token: string, file: Blob): Promise<boolean>;
};

export type FlowResult =
  | { ok: true }
  | { ok: false; message: string; resetFiles: boolean };

export type FieldErrors = Partial<Record<"name" | "email" | "whatsapp" | "description" | "files", string>>;

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Remove spaces, dashes, dots and brackets, as the server does. */
export function cleanWhatsapp(v: string): string {
  return v.replace(/[\s\-().]/g, "");
}

export function validateFields(
  f: FormFields,
  opts: { signedIn: boolean; files: Array<{ name: string; size: number; type: string }> },
): FieldErrors {
  const e: FieldErrors = {};
  const name = f.name.trim();
  if (name.length < 1 || name.length > CLIENT_LIMITS.nameMax) e.name = COPY.validation.name;
  if (!opts.signedIn) {
    const email = f.email.trim();
    if (email.length > 254 || !EMAIL.test(email)) e.email = COPY.validation.email;
  }
  const wa = cleanWhatsapp(f.whatsapp);
  if (wa !== "" && !/^\+?[0-9]{7,15}$/.test(wa)) e.whatsapp = COPY.validation.whatsapp;
  const d = f.description.trim();
  if (d.length < CLIENT_LIMITS.descriptionMin) e.description = COPY.validation.descriptionShort;
  else if (d.length > CLIENT_LIMITS.descriptionMax) e.description = COPY.validation.descriptionLong;

  if (opts.files.length > 0) {
    if (!opts.signedIn) e.files = COPY.validation.needSignIn;
    else if (opts.files.length > CLIENT_LIMITS.maxFiles) e.files = COPY.validation.filesCount;
    else {
      for (const file of opts.files) {
        if (!(CLIENT_LIMITS.types as readonly string[]).includes(file.type)) {
          e.files = COPY.validation.filesType(file.name);
          break;
        }
        if (file.size > CLIENT_LIMITS.maxFileBytes || file.size <= 0) {
          e.files = COPY.validation.filesSize(file.name);
          break;
        }
      }
    }
  }
  return e;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

/** Turn a server answer into one plain sentence for the visitor. Never shows raw server text. */
export function messageFor(
  status: number,
  body: Record<string, unknown>,
  fileNames: string[] = [],
): { message: string; resetFiles: boolean } {
  const code = str(body.error);
  const E = COPY.errors;
  if (code === "file_rejected") {
    const idx = typeof body.index === "number" ? body.index : -1;
    return { message: E.file(fileNames[idx] ?? "a photo", str(body.reason)), resetFiles: true };
  }
  switch (code) {
    case "sign_in_required": return { message: E.signInRequired, resetFiles: false };
    case "verification_failed": return { message: E.humanFailed, resetFiles: false };
    case "too_many_open_tickets": return { message: E.openTickets, resetFiles: false };
    case "ticket_expired":
    case "ticket_invalid": return { message: E.sessionTimedOut, resetFiles: true };
    case "unknown_service":
    case "unknown_project": return { message: E.unknownChoice, resetFiles: false };
    case "invalid_input": return { message: E.invalid, resetFiles: false };
    case "rate_limited": {
      const s = typeof body.retryAfterSeconds === "number" ? body.retryAfterSeconds : 60;
      return { message: E.rate(s), resetFiles: false };
    }
  }
  if (status === 429) return { message: E.rate(60), resetFiles: false };
  return { message: E.server, resetFiles: false };
}

/**
 * The whole send: prepare (human check, ticket), upload each photo straight
 * to storage, then submit. Stops at the first problem and says why.
 */
export async function sendRequest(
  deps: FlowDeps,
  input: { turnstileToken: string; fields: FormFields; files: PickedFile[]; signedIn: boolean },
  onStep: (s: Step) => void = () => {},
): Promise<FlowResult> {
  const names = input.files.map((f) => f.name);
  const fail = (status: number, body: Record<string, unknown>): FlowResult => {
    const m = messageFor(status, body, names);
    return { ok: false, message: m.message, resetFiles: m.resetFiles };
  };

  try {
    onStep({ kind: "checking" });
    const prep = await deps.postJson("/api/requests/prepare", {
      turnstileToken: input.turnstileToken,
      files: input.files.map((f) => ({ name: f.name, size: f.size, type: f.type })),
    });
    if (prep.status !== 200) return fail(prep.status, prep.body);

    const ticket = str(prep.body.ticket);
    const uploads = Array.isArray(prep.body.uploads)
      ? (prep.body.uploads as Array<{ path?: unknown; token?: unknown }>)
      : [];
    if (!ticket || uploads.length !== input.files.length) {
      return { ok: false, message: COPY.errors.server, resetFiles: true };
    }

    for (let i = 0; i < uploads.length; i++) {
      onStep({ kind: "uploading", index: i + 1, total: uploads.length });
      const ok = await deps.uploadToSignedUrl(str(uploads[i].path), str(uploads[i].token), input.files[i].blob);
      if (!ok) return { ok: false, message: COPY.errors.upload, resetFiles: true };
    }

    onStep({ kind: "sending" });
    const f = input.fields;
    const sent = await deps.postJson("/api/requests", {
      ticket,
      fields: {
        name: f.name,
        // A signed-in ticket uses the account's own email; never send a second one.
        ...(input.signedIn ? {} : { email: f.email }),
        whatsapp: f.whatsapp,
        description: f.description,
        serviceSlug: f.serviceSlug,
        projectSlug: f.projectSlug,
        source: f.source ?? "",
      },
      files: uploads.map((u, i) => ({ path: str(u.path), name: input.files[i].name })),
    });
    if (sent.status === 200 && sent.body.ok === true) return { ok: true };
    return fail(sent.status, sent.body);
  } catch {
    return { ok: false, message: COPY.errors.network, resetFiles: false };
  }
}
