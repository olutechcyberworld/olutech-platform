/**
 * Wording of outgoing email. Transport and wording are kept apart, so a new
 * provider never touches the words and new words never touch a provider.
 * The wording is part of the legal review (see lib/intake/copy.ts).
 */
export const BRAND = "Olutech Digital Lab";

export type EmailContent = { subject: string; text: string; html: string };

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function checkedUrl(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new Error("The link in an email must be a full web address");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") {
    throw new Error("The link in an email must be an http or https address");
  }
  return u.toString();
}

/** The confirmation sent after a request is saved. No images, no tracking pixel. */
export function trackingEmailContent(input: { trackingUrl: string }): EmailContent {
  const url = checkedUrl(input.trackingUrl);
  const subject = `We received your request | ${BRAND}`;

  const text = [
    "We received your request.",
    "",
    "Open this link to follow its progress. If the page shows a Confirm my email button, press it so we can reach you:",
    url,
    "",
    "This link is private to you. Please do not forward it, because anyone who has it can see the status of your request.",
    "",
    `If you did not send a request to ${BRAND}, you can ignore this message.`,
    "",
    BRAND,
  ].join("\n");

  const safeUrl = escapeHtml(url);
  const html = [
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#0e1317">',
    "<p>We received your request.</p>",
    "<p>Open this link to follow its progress. If the page shows a Confirm my email button, press it so we can reach you:</p>",
    `<p><a href="${safeUrl}">${safeUrl}</a></p>`,
    "<p>This link is private to you. Please do not forward it, because anyone who has it can see the status of your request.</p>",
    `<p>If you did not send a request to ${escapeHtml(BRAND)}, you can ignore this message.</p>`,
    `<p>${escapeHtml(BRAND)}</p>`,
    "</div>",
  ].join("");

  return { subject, text, html };
}
