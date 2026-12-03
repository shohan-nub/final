import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd, faqEntity, serviceEntity, webPageEntity } from "../../../entity-structured-data";
import { inquiryLink } from "../../../services-data";
import { findServicePage, servicePages, deliveryProcess, type ServicePage } from "../../../service-pages";
import { breadcrumbs, contentUpdated, pageMetadata } from "../../../site-metadata";
import PageIntro from "../../PageIntro";
import shared from "../../AgencyPages.module.css";
import services from "../Services.module.css";
import styles from "./ServiceDetail.module.css";
import { delivery, formatUsd } from "@/lib/site-config";

// Shared by the four static routes under /services (static routes keep unknown
// /services/* URLs a real 404 instead of a streamed soft 404).
export function serviceMetadata(slug: ServicePage["slug"]) {
  const page = findServicePage(slug)!;
  return pageMetadata(page.path, page.title, page.description);
}

const updated = new Date(contentUpdated + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default function ServiceDetail({ slug }: { slug: ServicePage["slug"] }) {
  const page = findServicePage(slug);
  if (!page) notFound();
  const related = servicePages.filter(other => other.slug !== page.slug);

  return <>
    <JsonLd data={serviceEntity(page)} />
    <JsonLd data={webPageEntity({ path: page.path, name: page.heading, description: page.answer })} />
    <JsonLd data={breadcrumbs([{ name: "Services", path: "/services" }, { name: page.name, path: page.path }])} />
    <JsonLd data={faqEntity(page.faq)} />

    <PageIntro label="Services" heading={page.heading} description={page.answer}>
      <div className={styles.introActions}>
        <Link className={shared.button} href={inquiryLink(page.serviceId as Parameters<typeof inquiryLink>[0])}>Request a proposal <span aria-hidden="true">↗</span></Link>
        <p className={styles.updated}>Last updated <time dateTime={contentUpdated}>{updated}</time></p>
      </div>
    </PageIntro>

    <section className={styles.section} aria-labelledby="definition">
      <h2 id="definition">{page.definition.question}</h2>
      <div className={styles.body}><p>{page.definition.answer}</p></div>
    </section>

    <section className={styles.section} aria-labelledby="deliverables">
      <h2 id="deliverables">What does SparkLab deliver?</h2>
      <div className={styles.body}>
        <ul className={services.capabilities} role="list">{page.deliverables.map(item => <li key={item}>{item}</li>)}</ul>
      </div>
    </section>

    <section className={styles.section} aria-labelledby="pricing">
      <h2 id="pricing">How much does it cost, and how long does it take?</h2>
      <div className={styles.body}>
        <div className={services.range}>
          <span>Starting from</span>
          <strong>{formatUsd(page.facts.from)} <small>USD</small></strong>
        </div>
        {page.facts.upTo && <p>Large projects can reach about {formatUsd(page.facts.upTo)} USD.</p>}
        <p>{page.priceNote}</p>
        <p>{delivery.sentence}</p>
      </div>
    </section>

    <section className={styles.section} aria-labelledby="process">
      <h2 id="process">How does a project work?</h2>
      <div className={styles.body}>
        <ol className={styles.steps}>
          {deliveryProcess.map((step, index) => <li key={step.title}>
            <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
            <h3>{step.title}</h3>
            <p>{step.copy}</p>
          </li>)}
        </ol>
        <p><Link href="/approach" className={styles.inlineLink}>Read about SparkLab&apos;s delivery approach</Link>.</p>
      </div>
    </section>

    <section className={styles.section} aria-labelledby="stack">
      <h2 id="stack">Which technologies do you use?</h2>
      <div className={styles.body}>
        <p>{page.stack.intro}</p>
        <ul className={services.capabilities} role="list">{page.stack.items.map(item => <li key={item}>{item}</li>)}</ul>
      </div>
    </section>

    <section className={styles.section} aria-labelledby="faq">
      <h2 id="faq">Frequently asked questions</h2>
      <div className={styles.body}>
        {page.faq.map(item => <div key={item.question} className={styles.question}>
          <h3>{item.question}</h3>
          <p>{item.answer}</p>
        </div>)}
        <p><Link href="/faq" className={styles.inlineLink}>See all SparkLab FAQs</Link>.</p>
      </div>
    </section>

    <nav className={styles.section} aria-labelledby="related">
      <h2 id="related">Related services</h2>
      <ul className={styles.related} role="list">
        {related.map(other => <li key={other.slug}><Link href={other.path} className={shared.textLink}>{other.heading} <span aria-hidden="true">→</span></Link></li>)}
        <li><Link href="/services" className={shared.textLink}>All services and prices <span aria-hidden="true">→</span></Link></li>
        <li><Link href="/portfolio" className={shared.textLink}>Selected work <span aria-hidden="true">→</span></Link></li>
      </ul>
    </nav>

    <section className={shared.closing} aria-labelledby="service-cta">
      <h2 id="service-cta">{page.cta}.</h2>
      <Link className={shared.button} href="/contact">Contact SparkLab <span aria-hidden="true">↗</span></Link>
    </section>
  </>;
}
