import type { Metadata } from "next";
import { CONTACT, GENERAL_PRIVACY_URL, GENERAL_TERMS_URL } from "@/lib/site/config";
import { SCHEDULE, SCHEDULE_REVIEWED, SCHEDULE_UPDATED } from "@/lib/site/schedule";
import { DraftNotice, PageHero } from "../_components/ui";

export const metadata: Metadata = {
  title: "Digital Lab service schedule",
  description:
    "The privacy and service terms that apply to Olutech Digital Lab, read together with the general Privacy Notice and Terms of Use.",
  alternates: { canonical: "/schedule" },
};

export default function SchedulePage() {
  return (
    <>
      <PageHero
        eyebrow="Legal"
        title="Digital Lab service schedule"
        lede="What applies to your request and your build, on top of the general notices."
      />
      <div className="page-body">
        <div className="prose">
          <p className="read-with">
            Last updated {SCHEDULE_UPDATED}. Read with our <a href={GENERAL_PRIVACY_URL}>Privacy Notice</a> and{" "}
            <a href={GENERAL_TERMS_URL}>Terms of Use</a>.
          </p>
          {SCHEDULE_REVIEWED ? null : (
            <DraftNotice>
              This schedule is a draft until it has been reviewed by a qualified person. Questions about it can go to{" "}
              <a href={`mailto:${CONTACT.support}`}>{CONTACT.support}</a>.
            </DraftNotice>
          )}
          <ul className="toc" aria-label="On this page">
            {SCHEDULE.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>{s.title}</a>
              </li>
            ))}
          </ul>

          {SCHEDULE.map((section) => (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`}>
              <h2 id={`${section.id}-title`}>{section.title}</h2>
              {section.items.map((item) => (
                <p key={item.lead} className="schedule-term">
                  <strong>{item.lead}</strong> {item.text}
                </p>
              ))}
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
