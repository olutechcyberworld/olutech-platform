/** Wording of the tracking page. LEGAL REVIEW: the line about confirming an email address. */
export const TRACK_COPY = {
  title: "Your request",
  reference: "Reference",
  received: "Received",
  updated: "Last update",
  service: "About",
  notFound:
    "We could not find a request for this link. It may have been closed: a request that does not become an order is deleted after 7 days. Otherwise, please use the link from your email exactly as it was sent, or contact us on WhatsApp.",
  rateLimited: "Too many visits from your network. Please try again in a little while.",
  unavailable: "This page is not available right now. Please try again in a few minutes.",
  steps: {
    received: "Received",
    reviewing: "Under review",
    quoted: "Quote ready",
    accepted: "Accepted",
  },
  stepText: {
    received: "We have your request. We will start reviewing it soon.",
    reviewing: "We are reviewing your request and preparing a quote.",
    quoted: "Your quote is ready. Please check your email, and your spam folder, for it.",
    accepted: "Your request has been accepted. We will keep you updated by email.",
    closed:
      "This request has been closed. If you think this is a mistake, please contact us on WhatsApp and quote your reference.",
  },
  confirm: {
    heading: "Confirm your email address",
    // LEGAL REVIEW
    body: "Press the button to confirm that this is your email address. It lets us connect your request to your account when you accept a quote.",
    button: "Confirm my email",
    working: "Confirming...",
    done: "Thank you, your email address is confirmed.",
    failed: "We could not confirm it right now. Please try again in a few minutes.",
  },
} as const;
