import Link from "next/link";
import { JsonLd, faqEntity } from "../../entity-structured-data";
import { homeQuestions } from "../../home-faq-data";
import { quickAnswers, servicePages } from "../../service-pages";
import { breadcrumbs, contentUpdated, pageMetadata } from "../../site-metadata";
import PageIntro from "../PageIntro";
import shared from "../AgencyPages.module.css";
import styles from "../services/_detail/ServiceDetail.module.css";

const description = "Direct answers about SparkLab: AI automation and n8n costs, RAG chatbots, website and mobile app prices, 2–3 week timelines and working with international clients.";
export const metadata = pageMetadata("/faq", "FAQ: AI Automation, Websites & Apps", description);

// Each question appears once, so the FAQPage JSON-LD has no duplicates.
const quick = new Set(quickAnswers.map(item => item.question));
const groups = [
  { id: "quick-answers", title: "Quick answers", questions: quickAnswers, link: null },
  { id: "general", title: "About SparkLab", questions: homeQuestions, link: null },
  ...servicePages.map(page => ({ id: page.slug, title: page.name, questions: page.faq.filter(item => !quick.has(item.question)), link: { href: page.path, label: `More about ${page.heading.toLowerCase()}` } })),
];
const updated = new Date(contentUpdated + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default function FaqPage() {
  return <>
    <JsonLd data={breadcrumbs([{ name: "FAQ", path: "/faq" }])} />
    <JsonLd data={faqEntity(groups.flatMap(group => group.questions))} />
    <PageIntro label="FAQ" heading="Frequently Asked Questions" description="Short, direct answers about SparkLab, a Bangladesh-based creative technology and AI automation studio: what we build, what projects cost and how we work.">
      <p className={styles.updated} style={{ marginTop: 18 }}>Last updated <time dateTime={contentUpdated}>{updated}</time></p>
    </PageIntro>

    {groups.map(group => <section key={group.id} className={styles.section} aria-labelledby={`faq-${group.id}`}>
      <h2 id={`faq-${group.id}`}>{group.title}</h2>
      <div className={styles.body}>
        {group.questions.map(item => <div key={item.question} className={styles.question}>
          <h3>{item.question}</h3>
          <p>{item.answer}</p>
        </div>)}
        {group.link && <p><Link href={group.link.href} className={styles.inlineLink}>{group.link.label}</Link></p>}
      </div>
    </section>)}

    <section className={shared.closing} aria-labelledby="faq-cta">
      <h2 id="faq-cta">Still have a question?</h2>
      <Link className={shared.button} href="/contact">Ask SparkLab <span aria-hidden="true">↗</span></Link>
    </section>
  </>;
}
