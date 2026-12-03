import Link from "next/link";
import { JsonLd, organizationId } from "../../entity-structured-data";
import { breadcrumbs, canonicalUrl, pageMetadata, siteOrigin } from "../../site-metadata";
import { portfolio } from "@/lib/site-config";
import PageIntro from "../PageIntro";
import shared from "../AgencyPages.module.css";
import styles from "../services/_detail/ServiceDetail.module.css";

const description = "SparkLab portfolio: client work is confidential and shared under NDA on request. Capabilities in website design, brand identity, app interfaces and logo design.";
export const metadata = pageMetadata("/portfolio", "Portfolio: Confidential Client Work", description);

const portfolioUrl = canonicalUrl("/portfolio");
const page = {
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  "@id": `${portfolioUrl}#collection`,
  url: portfolioUrl,
  name: "SparkLab portfolio",
  description,
  isPartOf: { "@id": `${siteOrigin}/#website` },
  about: { "@id": organizationId },
  publisher: { "@id": organizationId },
};

export default function PortfolioPage() {
  return <>
    <JsonLd data={breadcrumbs([{ name: "Portfolio", path: "/portfolio" }])} />
    <JsonLd data={page} />
    <PageIntro label="Portfolio" heading="Our Work" description={portfolio.statement} />

    <section className={styles.section} aria-labelledby="capabilities">
      <h2 id="capabilities">What kind of work does SparkLab do?</h2>
      <div className={styles.body}>
        {portfolio.capabilities.map(item => <div key={item.title} className={styles.question}>
          <h3>{item.title}</h3>
          <p>{item.summary}</p>
        </div>)}
      </div>
    </section>

    <section className={styles.section} aria-labelledby="nda">
      <h2 id="nda">Can I see examples of past projects?</h2>
      <div className={styles.body}>
        <p>Yes, on request. Because client details are confidential, we share project details and walkthroughs under NDA during a discovery call. <Link href="/contact" className={styles.inlineLink}>Ask for examples</Link>.</p>
      </div>
    </section>

    <nav className={styles.section} aria-labelledby="portfolio-services">
      <h2 id="portfolio-services">Services</h2>
      <ul className={styles.related} role="list">
        <li><Link href="/services/ai-automation" className={shared.textLink}>AI automation, n8n workflows and RAG chatbots <span aria-hidden="true">→</span></Link></li>
        <li><Link href="/services/web-development" className={shared.textLink}>Website design and Next.js development <span aria-hidden="true">→</span></Link></li>
        <li><Link href="/services/mobile-apps" className={shared.textLink}>Mobile app development with React Native <span aria-hidden="true">→</span></Link></li>
        <li><Link href="/services/custom-software" className={shared.textLink}>Custom software and web applications <span aria-hidden="true">→</span></Link></li>
      </ul>
    </nav>

    <section className={shared.closing} aria-labelledby="portfolio-cta">
      <h2 id="portfolio-cta">Want to see relevant examples?</h2>
      <Link className={shared.button} href="/contact">Request examples under NDA <span aria-hidden="true">↗</span></Link>
    </section>
  </>;
}
