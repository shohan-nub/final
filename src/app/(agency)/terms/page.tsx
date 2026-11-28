import Link from "next/link";
import { JsonLd } from "../../entity-structured-data";
import { breadcrumbs, contentUpdated, pageMetadata } from "../../site-metadata";
import { contact, officeAddress, pricing, site } from "@/lib/site-config";
import PageIntro from "../PageIntro";
import styles from "../services/_detail/ServiceDetail.module.css";

const description = "Terms for using the SparkLab website: how information and prices on the site should be read, and how project work is agreed with SparkLab.";
export const metadata = pageMetadata("/terms", "Terms of Use", description);

const updated = new Date(contentUpdated + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// Generic website terms. Project contracts are agreed separately with each client.
const sections = [
  { title: "Using this website", copy: `This website gives general information about ${site.name} and its services. You may browse it and contact us through it. Please do not misuse it, for example by attempting to access the private admin area or by sending spam through the forms.` },
  { title: "Prices and timelines", copy: `${pricing.note} Delivery times on this site are typical estimates and depend on scope. Nothing on this website is a binding offer.` },
  { title: "Project work", copy: "The scope, price, schedule, ownership of work and other terms of any project are set out in a separate written agreement or proposal between you and SparkLab. That agreement takes precedence over this page." },
  { title: "Content and trademarks", copy: `The ${site.name} name, logo, text and design of this website belong to ${site.name} unless stated otherwise. Third-party names and logos shown on the site belong to their owners.` },
  { title: "Links to other services", copy: "The site links to third-party services such as Cal.com and Google Meet for booking calls. Their own terms apply when you use them." },
  { title: "Changes", copy: "We may update this page from time to time. The date at the top shows when it last changed." },
];

export default function TermsPage() {
  return <>
    <JsonLd data={breadcrumbs([{ name: "Terms", path: "/terms" }])} />
    <PageIntro label="Legal" heading="Terms of Use" description={`The terms for using the ${site.name} website.`}>
      <p className={styles.updated} style={{ marginTop: 18 }}>Last updated <time dateTime={contentUpdated}>{updated}</time></p>
    </PageIntro>
    {sections.map((section, index) => <section key={section.title} className={styles.section} aria-labelledby={`terms-${index}`}>
      <h2 id={`terms-${index}`}>{section.title}</h2>
      <div className={styles.body}><p>{section.copy}</p></div>
    </section>)}
    <section className={styles.section} aria-labelledby="terms-contact">
      <h2 id="terms-contact">Contact</h2>
      <div className={styles.body}>
        <p>{site.name}, {officeAddress}. Email <a className={styles.inlineLink} href={`mailto:${contact.email}`}>{contact.email}</a>. See also our <Link className={styles.inlineLink} href="/privacy-policy">Privacy Policy</Link>.</p>
      </div>
    </section>
  </>;
}
