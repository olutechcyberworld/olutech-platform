/**
 * Every sentence the request page shows lives here, so wording can change
 * without touching the logic. Lines marked LEGAL REVIEW must be reviewed
 * by a qualified person (Nigeria Data Protection Act 2023) before launch.
 */
export const COPY = {
  title: "Request a project",
  intro:
    "Tell us what you need built or documented. We reply by email with a quote and a private link where you can follow your request.",
  fields: {
    name: "Your name",
    email: "Your email",
    emailSignedIn: "We will use the email of your signed-in account:",
    whatsapp: "WhatsApp number (optional)",
    whatsappHint: "With country code, for example +234 801 234 5678",
    service: "What do you need?",
    serviceAny: "Not sure yet",
    description: "Describe your project",
    descriptionHint: "What should it do, what do you have already, and when do you need it?",
    inspired: "This request is inspired by the project:",
  },
  files: {
    heading: "Photos (optional)",
    hint: "Up to 5 photos (JPEG, PNG or WebP, 10 MB each). We remove location and camera details from every photo.",
    signInPrompt: "Want to attach photos? Sign in with Google first. Your typed answers are kept.",
    signIn: "Sign in with Google",
    orWhatsApp: "Prefer not to sign in? Send your files on WhatsApp instead.",
    remove: "Remove",
  },
  // LEGAL REVIEW: wording, lawful basis, and whether consent must be recorded.
  consentNotice:
    "By sending this request you agree that we use your details to reply to you and carry out the work, as described in our Privacy Notice.",
  privacyLink: "Privacy Notice",
  submit: "Send request",
  steps: {
    waiting: "Checking that you are human...",
    checking: "Checking your request...",
    uploading: (i: number, n: number) => `Uploading photo ${i} of ${n}...`,
    sending: "Sending your request...",
  },
  done: {
    title: "Request received",
    body: "Thank you. We have your request and will reply by email. Please check your inbox, and your spam folder, for a private link to follow its progress.",
    again: "Send another request",
  },
  whatsAppButton: "Chat on WhatsApp",
  errors: {
    network: "We could not reach the server. Check your connection and try again.",
    signInRequired:
      "Please sign in with Google to attach photos, or remove the photos to send without signing in.",
    humanFailed: "We could not confirm that you are human. Please wait a moment and try again.",
    server:
      "Something went wrong on our side. Please try again in a few minutes, or contact us on WhatsApp.",
    openTickets: "You have several uploads waiting. Please wait a few minutes and try again.",
    sessionTimedOut: "Your session timed out. Please press Send request again.",
    invalid: "Please check the form and try again.",
    unknownChoice: "That service or project is no longer available. Please choose another.",
    rate: (seconds: number) => {
      const mins = Math.max(1, Math.ceil(seconds / 60));
      return `Too many attempts. Please wait about ${mins} minute${mins === 1 ? "" : "s"} and try again, or contact us on WhatsApp.`;
    },
    file: (name: string, reason: string) => {
      const why: Record<string, string> = {
        type: "is not a JPEG, PNG or WebP photo",
        corrupt: "could not be read",
        too_many_pixels: "has too many pixels",
        animated: "is animated, which we do not accept",
        too_big: "is too large",
        missing: "did not finish uploading",
      };
      return `The photo "${name}" ${why[reason] ?? "could not be accepted"}. Please choose your photos again.`;
    },
    upload: "A photo could not be uploaded. Please choose your photos again and retry.",
  },
  validation: {
    name: "Please enter your name (up to 120 characters).",
    email: "Please enter a valid email address.",
    whatsapp: "Use digits only with country code, for example +2348012345678.",
    descriptionShort: "Please write at least 10 characters.",
    descriptionLong: "Please keep it under 5,000 characters.",
    filesCount: "You can attach at most 5 photos.",
    filesType: (name: string) => `"${name}" is not a JPEG, PNG or WebP photo.`,
    filesSize: (name: string) => `"${name}" is larger than 10 MB.`,
    needSignIn: "Sign in to attach photos, or remove them.",
  },
} as const;
