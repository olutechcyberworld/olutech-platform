import type { Metadata } from "next";
import { CONTACT_NOTE } from "@/lib/site/config";
import { DraftNotice, PageTitle, Prose } from "../_components/ui";

export const metadata: Metadata = {
  title: "Privacy notice",
  description: "What personal information Olutech Cyberworld collects, why, and how long it is kept.",
};

export default function PrivacyPage() {
  return (
    <Prose>
      <PageTitle>Privacy notice</PageTitle>
      <DraftNotice />

      <p>
        This notice explains what information we collect when you use this site, why we collect it, who helps us
        process it and what choices you have. We handle personal data in line with the Nigeria Data Protection Act
        2023. [Legal review: confirm the controller details, the lawful bases and any registration duties.]
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Your request.</strong> Your name, your email address, an optional WhatsApp number, the
          description of your project and, if you attach them, photos. We use these to answer you and to prepare a
          quote.
        </li>
        <li>
          <strong>Your account.</strong> If you sign in with Google, we receive the name and email address on that
          account. We use them to link your requests and, later, your orders to you. We do not receive your Google
          password.
        </li>
        <li>
          <strong>Photos.</strong> Photos are checked and rebuilt on our servers. Hidden camera data such as
          location is removed, and the original file is deleted.
        </li>
        <li>
          <strong>Protection against abuse.</strong> We turn your network address into a scrambled value and use it
          only to limit how often the forms can be used. The scrambled value and the temporary upload records that
          carry it are deleted after 48 hours. The forms also use a bot check from Cloudflare, which looks at
          signals from your browser to tell people from automated programs.
        </li>
      </ul>

      <h2>Cookies and similar storage</h2>
      <p>
        We use only what the site needs to work: sign-in session cookies, a short-lived cookie that remembers which
        page to return you to after you sign in, and a temporary copy of what you typed in the request form, kept
        in your browser tab so it survives the sign-in step. We do not currently use advertising or analytics
        cookies. [Confirm the list again before launch.]
      </p>

      <h2>Who helps us process it</h2>
      <p>
        We use Supabase for the database, file storage and sign-in, Netlify to host the site, Cloudflare for the
        bot check and the domain, and Google for sign-in. Some portfolio pages contain a video hosted on YouTube.
        The video loads only after you press play, and only then does YouTube receive information from your
        browser. [Add the email provider once chosen. Confirm where each
        provider stores data and whether any transfer outside Nigeria needs additional safeguards.]
      </p>

      <h2>How long we keep it</h2>
      <p>
        [To be confirmed in the legal review: how long we keep requests that did not become orders, declined
        requests, photos, and records of finished orders.]
      </p>

      <h2>Showing finished work</h2>
      <p>
        We may show an anonymised version of finished work on this site. For work built through this platform we do
        this only with your permission, which you can withdraw at any time. After withdrawal, the work stops being
        shown at once, and copies held in caches expire shortly afterwards.
      </p>

      <h2>Your choices</h2>
      <p>
        You can ask us to see, correct or delete the personal data we hold about you, and to stop using it for a
        given purpose. [Legal review: complete the list of rights and the complaint route.] {CONTACT_NOTE}
      </p>

      <h2>Changes</h2>
      <p>We will update this page when what we do changes, and show the date of the latest version here. [Add the date at launch.]</p>
    </Prose>
  );
}
