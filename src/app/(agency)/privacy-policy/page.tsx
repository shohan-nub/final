import Link from "next/link";
import { JsonLd } from "../../entity-structured-data";
import { breadcrumbs, contentUpdated, pageMetadata } from "../../site-metadata";
import { contact, officeAddress, site } from "@/lib/site-config";
import PageIntro from "../PageIntro";
import styles from "../services/_detail/ServiceDetail.module.css";

const description = "How SparkLab handles the information you send through this website: project inquiries, discovery-call bookings and email. No analytics or advertising trackers.";
export const metadata = pageMetadata("/privacy-policy", "Privacy Policy", description);

const updated = new Date(contentUpdated + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// Plain description of what this site actually does. Not legal advice; review with counsel if needed.
const sections = [
  { title: "What information do we collect?", copy: "Only what you choose to send us. The project inquiry form asks for your name, email address and message, and optionally your company, website, the service you are interested in, your budget range and timeline. If you email us, we receive your email address and message." },
  { title: "How do we use it?", copy: `To reply to your inquiry, prepare a proposal and run the project you ask us about. Form submissions are delivered to the ${site.name} team by email. We do not sell your information or use it for advertising.` },
  { title: "Do you use cookies or analytics?", copy: "The public website does not use analytics, advertising or tracking cookies. Your browser may store a display preference locally. Sign-in cookies are used only on the private admin area for the SparkLab team." },
  { title: "What about discovery-call bookings?", copy: "Discovery calls are booked through Cal.com and held on Google Meet. When you book, those services process the details you enter under their own privacy policies." },
  { title: "Does the voice prompt record me?", copy: "No. If you allow microphone access for the homepage voice animation, the sound level is used in your browser only to animate it. Audio is not recorded or sent to us." },
  { title: "How long do you keep it, and can I ask you to delete it?", copy: `We keep inquiry emails for as long as they are needed to respond and to run any resulting project. You can ask us to see, correct or delete the information you sent by emailing ${contact.email}.` },
];

export default function PrivacyPolicyPage() {
  return <>
    <JsonLd data={breadcrumbs([{ name: "Privacy Policy", path: "/privacy-policy" }])} />
    <PageIntro label="Legal" heading="Privacy Policy" description={`How ${site.name} handles the information you send through this website.`}>
      <p className={styles.updated} style={{ marginTop: 18 }}>Last updated <time dateTime={contentUpdated}>{updated}</time></p>
    </PageIntro>
    {sections.map((section, index) => <section key={section.title} className={styles.section} aria-labelledby={`privacy-${index}`}>
      <h2 id={`privacy-${index}`}>{section.title}</h2>
      <div className={styles.body}><p>{section.copy}</p></div>
    </section>)}
    <section className={styles.section} aria-labelledby="privacy-contact">
      <h2 id="privacy-contact">Who can I contact?</h2>
      <div className={styles.body}>
        <p>{site.name}, {officeAddress}. Email <a className={styles.inlineLink} href={`mailto:${contact.email}`}>{contact.email}</a>. See also our <Link className={styles.inlineLink} href="/terms">Terms</Link>.</p>
      </div>
    </section>
  </>;
}
