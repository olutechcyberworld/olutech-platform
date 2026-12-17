/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/ban-ts-comment -- loose typing is fine for test doubles */
// @ts-nocheck -- needs dev-only libraries (jsdom, testing-library); see lib/intake/README.md. Skipping the type check keeps `next build` safe without them.
// Exercises the real RequestForm component in a simulated browser (jsdom).
// The network is replaced by a script; Turnstile is replaced by a fake.
import { test, before, afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost:3000/request", pretendToBeVisual: true });
const w = dom.window as any;
const g = globalThis as any;
for (const k of ["window", "document", "HTMLElement", "HTMLInputElement", "Node", "Event", "MouseEvent", "File", "FileList", "Blob", "MutationObserver", "getComputedStyle", "sessionStorage", "localStorage", "SVGElement", "KeyboardEvent", "HTMLFormElement"]) {
  Object.defineProperty(g, k, { value: w[k], configurable: true, writable: true });
}
Object.defineProperty(g, "navigator", { value: w.navigator, configurable: true });
g.IS_REACT_ACT_ENVIRONMENT = true;
process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "1x00000000000000000000AA";
process.env.NEXT_PUBLIC_WHATSAPP_NUMBER = "+234 801 234 5678";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example-project.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_dummy";

// The project is CommonJS, so load these after the fake browser exists, inside a hook.
let render: any, screen: any, fireEvent: any, waitFor: any, cleanup: any, act: any, RequestForm: any;
before(async () => {
  ({ render, screen, fireEvent, waitFor, cleanup, act } = await import("@testing-library/react"));
  ({ RequestForm } = await import("@/app/(site)/request/request-form"));
});

// ---- scripted network ----
type Script = {
  session?: { signedIn: boolean; email?: string | null };
  prepare?: { status: number; body: any };
  submit?: { status: number; body: any };
  services?: Array<{ slug: string; name: string }>;
  uploadStatus?: number;
};
let script: Script = {};
let log: Array<{ url: string; method: string; body?: any }> = [];
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

g.fetch = async (input: any, init: any = {}) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const method = (init.method ?? "GET").toUpperCase();
  const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
  log.push({ url, method, body });
  if (url.endsWith("/api/requests/session")) return json(200, script.session ?? { signedIn: false });
  if (url.endsWith("/api/requests/prepare")) {
    return json(script.prepare?.status ?? 200, script.prepare?.body ?? { ticket: "T".repeat(43), expiresInSeconds: 1800, uploads: (body.files as any[]).map((_, i) => ({ path: `pending/id/${i}.jpg`, token: `tok${i}` })) });
  }
  if (url.endsWith("/api/requests")) return json(script.submit?.status ?? 200, script.submit?.body ?? { ok: true });
  if (url.includes("/rest/v1/services")) return json(200, script.services ?? []);
  if (url.includes("/rest/v1/projects")) return json(200, { title: "Smart meter" });
  if (url.includes("/storage/v1/object/upload/sign/")) return json(script.uploadStatus ?? 200, { Key: "ok" });
  return json(404, {});
};

// ---- fake Turnstile ----
let tsOptions: any = null; let tsResets = 0;
function installTurnstile() {
  tsOptions = null; tsResets = 0;
  w.turnstile = { render: (_el: unknown, o: any) => { tsOptions = o; return "widget-1"; }, reset: () => { tsResets++; }, remove: () => {} };
}
const giveToken = async (t = "TS-1") => { await waitFor(() => assert.ok(tsOptions, "widget rendered")); act(() => tsOptions.callback(t)); };

beforeEach(() => { script = {}; log = []; w.sessionStorage.clear(); installTurnstile(); });
afterEach(() => cleanup());

const by = (label: RegExp | string) => screen.getByLabelText(label) as HTMLInputElement;
async function ready() { await waitFor(() => assert.ok(screen.queryByLabelText(/Your name/), "form shown")); }
function fill(name: string, email: string | null, desc: string, wa = "") {
  fireEvent.change(by(/Your name/), { target: { value: name } });
  if (email !== null) fireEvent.change(by(/Your email/), { target: { value: email } });
  if (wa) fireEvent.change(by(/WhatsApp number/), { target: { value: wa } });
  fireEvent.change(by(/Describe your project/), { target: { value: desc } });
}
const sendBtn = () => screen.getByRole("button", { name: "Send request" }) as HTMLButtonElement;
const calls = (suffix: string) => log.filter((c) => c.url.endsWith(suffix) && c.method === "POST");
const file = (name: string, type = "image/jpeg", size = 2000) => new w.File([new Uint8Array(size)], name, { type });

test("signed out: email asked, sign-in link and WhatsApp offered, no file picker, button waits for the human check", async () => {
  script.services = [{ slug: "iot-build", name: "IoT build" }];
  render(<RequestForm />);
  await ready();
  assert.ok(by(/Your email/));
  await waitFor(() => assert.ok(screen.getByRole("option", { name: "IoT build" })));
  const link = screen.getByRole("link", { name: "Sign in with Google" }) as HTMLAnchorElement;
  assert.equal(link.getAttribute("href"), "/login?next=/request");
  const wa = screen.getByRole("link", { name: "Chat on WhatsApp" }) as HTMLAnchorElement;
  assert.equal(wa.href, "https://wa.me/2348012345678");
  assert.equal(document.querySelector('input[type="file"]'), null);
  assert.equal(sendBtn().disabled, true);
  assert.ok(screen.getByText(/Checking that you are human/));
  await giveToken();
  await waitFor(() => assert.equal(sendBtn().disabled, false));
  assert.equal(tsOptions.action, "request", "the server checks this exact action");
  assert.equal(tsOptions.sitekey, "1x00000000000000000000AA");
});

test("invalid input is explained on the page and nothing is sent", async () => {
  render(<RequestForm />);
  await ready(); await giveToken();
  await waitFor(() => assert.equal(sendBtn().disabled, false));
  fireEvent.click(sendBtn());
  await waitFor(() => assert.ok(screen.getByText(/Please enter your name/)));
  assert.ok(screen.getByText(/valid email address/));
  assert.ok(screen.getByText(/at least 10 characters/));
  assert.equal(calls("/api/requests/prepare").length, 0);
  assert.equal(by(/Your name/).getAttribute("aria-invalid"), "true");
});

test("guest happy path: human-check token used once, success shown, form cleared, widget reset", async () => {
  render(<RequestForm />);
  await ready(); await giveToken("TS-ONCE");
  fill("Ada", "ada@x.test", "Build me a smart energy meter", "+234 801 234 5678");
  await waitFor(() => assert.equal(sendBtn().disabled, false));
  fireEvent.click(sendBtn());
  const firstWidget = tsOptions;
  await waitFor(() => assert.ok(screen.getByText("Request received")));
  assert.equal(calls("/api/requests/prepare")[0].body.turnstileToken, "TS-ONCE");
  const sub = calls("/api/requests")[0].body;
  assert.equal(sub.fields.email, "ada@x.test");
  assert.equal(sub.fields.description, "Build me a smart energy meter");
  assert.ok(!JSON.stringify(sub).includes("TS-ONCE"));
  fireEvent.click(screen.getByRole("button", { name: "Send another request" }));
  await ready();
  assert.equal(by(/Your name/).value, "", "form starts empty again");
  assert.equal(sendBtn().disabled, true, "the spent token is gone; a fresh one is needed");
  await waitFor(() => assert.notEqual(tsOptions, firstWidget), { timeout: 2000 }); // a brand-new widget was created
  act(() => tsOptions.callback("TS-NEW"));
  await waitFor(() => assert.equal(sendBtn().disabled, false));
});

test("a failed send shows one plain message, keeps the typed text, and demands a fresh token", async () => {
  script.prepare = { status: 503, body: { error: "verification_unavailable", message: "INTERNAL-DETAIL" } };
  render(<RequestForm />);
  await ready(); await giveToken();
  fill("Ada", "ada@x.test", "Build me a smart energy meter");
  await waitFor(() => assert.equal(sendBtn().disabled, false));
  fireEvent.click(sendBtn());
  await waitFor(() => assert.ok(screen.getByRole("alert")));
  assert.match(screen.getByRole("alert").textContent ?? "", /something went wrong on our side/i);
  assert.ok(!document.body.textContent!.includes("INTERNAL-DETAIL"));
  assert.equal(by(/Your name/).value, "Ada");
  assert.equal(tsResets, 1);
  await waitFor(() => assert.equal(sendBtn().disabled, true));
  await giveToken("TS-2");
  await waitFor(() => assert.equal(sendBtn().disabled, false));
});

test("signed in: account email shown instead of a field, photos can be added and removed, upload then send", async () => {
  script.session = { signedIn: true, email: "me@x.test" };
  render(<RequestForm />);
  await ready();
  await waitFor(() => assert.ok(screen.getByText("me@x.test")));
  assert.equal(screen.queryByLabelText(/Your email/), null);
  assert.equal(screen.queryByRole("link", { name: "Sign in with Google" }), null);
  const picker = document.querySelector('input[type="file"]') as HTMLInputElement;
  assert.ok(picker); assert.match(picker.accept, /image\/jpeg,image\/png,image\/webp/);
  fireEvent.change(picker, { target: { files: [file("one.jpg"), file("two.jpg"), file("three.jpg")] } });
  await waitFor(() => assert.ok(screen.getByText("three.jpg")));
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[1]);
  await waitFor(() => assert.equal(screen.queryByText("two.jpg"), null));
  await giveToken();
  fill("Ada", null, "Build me a smart energy meter");
  await waitFor(() => assert.equal(sendBtn().disabled, false));
  fireEvent.click(sendBtn());
  await waitFor(() => assert.ok(screen.getByText("Request received")));
  assert.deepEqual(calls("/api/requests/prepare")[0].body.files.map((f: any) => f.name), ["one.jpg", "three.jpg"]);
  const puts = log.filter((c) => c.method === "PUT" && c.url.includes("/storage/v1/object/upload/sign/"));
  assert.equal(puts.length, 2, "each photo goes straight to storage");
  const sub = calls("/api/requests")[0].body;
  assert.equal("email" in sub.fields, false, "no second email is sent for a signed-in ticket");
  assert.deepEqual(sub.files.map((f: any) => f.name), ["one.jpg", "three.jpg"]);
});

test("photos are checked before anything is sent", async () => {
  script.session = { signedIn: true, email: "me@x.test" };
  render(<RequestForm />);
  await ready(); await waitFor(() => assert.ok(screen.getByText("me@x.test")));
  const picker = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(picker, { target: { files: [file("doc.pdf", "application/pdf")] } });
  await giveToken(); fill("Ada", null, "Build me a smart energy meter");
  await waitFor(() => assert.equal(sendBtn().disabled, false));
  fireEvent.click(sendBtn());
  await waitFor(() => assert.ok(screen.getByText(/"doc\.pdf" is not a JPEG, PNG or WebP/)));
  assert.equal(calls("/api/requests/prepare").length, 0);
});

test("a photo the server rejects is named, and the list is cleared", async () => {
  script.session = { signedIn: true, email: "me@x.test" };
  script.submit = { status: 422, body: { error: "file_rejected", index: 0, reason: "corrupt" } };
  render(<RequestForm />);
  await ready(); await waitFor(() => assert.ok(screen.getByText("me@x.test")));
  fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file("broken.jpg")] } });
  await giveToken(); fill("Ada", null, "Build me a smart energy meter");
  await waitFor(() => assert.equal(sendBtn().disabled, false));
  fireEvent.click(sendBtn());
  await waitFor(() => assert.match(screen.getByRole("alert").textContent ?? "", /"broken\.jpg" could not be read/));
  assert.equal(screen.queryByText("broken.jpg"), null, "the list is cleared");
});

test("a failed upload stops before submit and clears the list", async () => {
  script.session = { signedIn: true, email: "me@x.test" };
  script.uploadStatus = 500;
  render(<RequestForm />);
  await ready(); await waitFor(() => assert.ok(screen.getByText("me@x.test")));
  fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file("a.jpg")] } });
  await giveToken(); fill("Ada", null, "Build me a smart energy meter");
  await waitFor(() => assert.equal(sendBtn().disabled, false));
  fireEvent.click(sendBtn());
  await waitFor(() => assert.match(screen.getByRole("alert").textContent ?? "", /could not be uploaded/));
  assert.equal(calls("/api/requests").length, 0, "nothing submitted");
});

test("typed answers survive the trip to sign in", async () => {
  render(<RequestForm />);
  await ready();
  fill("Ada", "ada@x.test", "Build me a smart energy meter", "+2348012345678");
  const link = screen.getByRole("link", { name: "Sign in with Google" });
  link.addEventListener("click", (e) => e.preventDefault()); // stay on the test page
  fireEvent.click(link);
  const saved = JSON.parse(w.sessionStorage.getItem("olu_request_draft"));
  assert.equal(saved.name, "Ada"); assert.equal(saved.description, "Build me a smart energy meter");
  cleanup();
  script.session = { signedIn: true, email: "me@x.test" };
  render(<RequestForm />);
  await ready();
  await waitFor(() => assert.equal(by(/Your name/).value, "Ada"));
  assert.equal(by(/Describe your project/).value, "Build me a smart energy meter");
  assert.equal(w.sessionStorage.getItem("olu_request_draft"), null, "draft is removed once restored");
});

test("the human check failing to load is explained and the button stays off", async () => {
  render(<RequestForm />);
  await ready();
  await waitFor(() => assert.ok(tsOptions));
  act(() => tsOptions["error-callback"]());
  await waitFor(() => assert.ok(screen.getByRole("alert")));
  assert.match(screen.getByRole("alert").textContent ?? "", /confirm that you are human/);
  assert.equal(sendBtn().disabled, true);
  act(() => tsOptions.callback("TS-RECOVERED"));
  await waitFor(() => assert.equal(sendBtn().disabled, false));
  act(() => tsOptions["expired-callback"]());
  await waitFor(() => assert.equal(sendBtn().disabled, true), { timeout: 2000 });
});
