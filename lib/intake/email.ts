export type TrackingEmail = { to: string; trackingUrl: string };

/** Returns true when the message was handed to a provider. */
export type EmailSender = (m: TrackingEmail) => Promise<boolean>;

/**
 * Placeholder sender until an email provider is chosen. In development it
 * prints the link to the server console. In production it sends nothing and
 * says so loudly; the request is still saved, so nothing is lost.
 * Replace the body of this function with the provider call later.
 */
export function defaultEmailSender(isProduction: boolean): EmailSender {
  return async ({ to, trackingUrl }) => {
    if (!isProduction) {
      console.info(`[intake:dev-email] to=${to} link=${trackingUrl}`);
      return true;
    }
    console.error("[intake] no email provider configured; tracking link was not sent");
    return false;
  };
}
