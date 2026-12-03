import Image from "next/image";
import Link from "next/link";
import { JsonLd, organizationId, serviceOffer, webPageEntity } from "../../entity-structured-data";
import { delivery, formatUsd, location, pricing, priceText, serviceFacts, site } from "@/lib/site-config";
import { inquiryLink, services } from "../../services-data";
import { breadcrumbs, canonicalUrl, pageMetadata } from "../../site-metadata";
import { servicePages } from "../../service-pages";
import PageIntro from "../PageIntro";
import shared from "../AgencyPages.module.css";
import DiscoveryGraphic from "./DiscoveryGraphic";
import ServiceHighlights from "./ServiceHighlights";
import TechnologyStack from "./TechnologyStack";
import styles from "./Services.module.css";

const intro = `SparkLab is a ${location.summary} ${site.tagline}. We build AI automation, websites, web apps, custom software and mobile apps for ${site.audience}. ${delivery.sentence}`;
const description = "SparkLab services and starting prices: AI automation with n8n and RAG, Next.js websites, React Native mobile apps and custom software. Typically 2–3 weeks.";
const automationService = "ai-automation";

const serviceCatalog = services.map(service => service.id === automationService
  ? {
      ...service,
      title: "AI Workflow Automation Services",
      description: "SparkLab connects your tools to route inquiries, sync records, and run recurring reports. A workflow follows predefined steps. An AI agent can use context to choose among allowed actions within that workflow. Assistants and chatbots can collect details and answer common questions.",
      capabilities: [...service.capabilities, "AI Agent Development", "Business Intelligence"],
    }
  : service);

const servicesUrl = canonicalUrl("/services");
const serviceEntities = {
  "@context": "https://schema.org",
  "@graph": serviceCatalog.map(({ id, title, description, price }) => {
    const url = `${servicesUrl}#${id}`;
    const detail = servicePages.find(page => page.serviceId === id);

    return {
      "@type": "Service",
      "@id": url,
      url,
      name: title,
      description,
      provider: { "@id": organizationId },
      areaServed: location.areaServed,
      ...(price ? { offers: serviceOffer(price.slug, detail ? canonicalUrl(detail.path) : url) } : {}),
    };
  }),
};

export const metadata = pageMetadata("/services", "AI Workflow Automation Services", description);

export default function ServicesPage() {
  return (
    <>
      <JsonLd data={serviceEntities} />
      <JsonLd data={webPageEntity({ path: "/services", name: "SparkLab services", description })} />
      <JsonLd data={breadcrumbs([{ name: "Services", path: "/services" }])} />
      <PageIntro label="Services" heading="AI Workflow Automation and Digital Services" description={intro} />

      <ServiceHighlights />

      <nav className={styles.index} aria-label="Jump to a service">
        {serviceCatalog.map(service => (
          <a href={`#${service.id}`} key={service.id}>
            {service.title}
          </a>
        ))}
      </nav>

      {serviceCatalog.map(service => (
        <article
          className={styles.service}
          data-service={service.id}
          id={service.id}
          key={service.id}
          aria-labelledby={`${service.id}-title`}
          tabIndex={-1}
        >
          <div className={`${styles.copy} ${shared.reveal}`}>
            <h2 id={`${service.id}-title`}>{service.title}</h2>
            <p className={styles.description}>{service.description}</p>
            {service.id === automationService && (
              <p className={styles.description}>
                For example, a customer inquiry workflow can collect a message, send it to the right team, and record it for follow-up. Share the task and the tools you use so we can define the workflow and scope the build.
                {" "}<Link href="/approach#process-title" style={{ textDecoration: "underline" }}>See how we plan and test a project</Link>.
              </p>
            )}
            <ul className={styles.capabilities} aria-label="Capabilities" role="list">
              {service.capabilities.map(capability => <li key={capability}>{capability}</li>)}
            </ul>
            <div className={styles.actions}>
              <div className={styles.range}>
                <span>{service.price ? "Starting from" : "Pricing"}</span>
                <strong>
                  {service.price ? <>{formatUsd(service.price.from)} <small>USD</small></> : "Quote after scoping"}
                </strong>
              </div>
              <Link className={shared.button} href={inquiryLink(service.id)} aria-label={`Get a quote for ${service.title}`}>
                Get a Quote <span aria-hidden="true">↗</span>
              </Link>
            </div>
            {(() => {
              const detail = servicePages.find(page => page.serviceId === service.id);
              return detail && <Link className={shared.textLink} href={detail.path}>{detail.heading}: process, tech stack and FAQ <span aria-hidden="true">→</span></Link>;
            })()}
            {service.id === automationService && (
              <>
                <p className={styles.description}>
                  Your quote reflects the number of workflows, required integrations, custom AI capabilities and development scope. We work with n8n, Ollama (local LLMs), Gemini, OpenAI, RAG and pgvector.
                </p>
              </>
            )}
          </div>
          <div className={`${styles.visual} ${shared.reveal} ${shared.revealLater}`}>
            <div className={styles.photo}>
              <Image src={service.image.src} alt={service.image.alt} fill sizes="auto, (max-width: 740px) 90vw, (max-width: 1200px) 48vw, 640px" />
            </div>
            {service.id === "seo-geo" && <DiscoveryGraphic />}
          </div>
        </article>
      ))}

      <p className={styles.disclaimer}>{pricing.note} Custom software and web apps start {priceText(serviceFacts["custom-software"])}.</p>

      <TechnologyStack />

      <section className={`${shared.closing} ${shared.reveal}`} aria-labelledby="services-cta-heading">
        <h2 id="services-cta-heading">Have a project in mind?</h2>
        <Link className={shared.button} href="/contact#discovery-heading">Book a Discovery Call <span aria-hidden="true">↗</span></Link>
      </section>
    </>
  );
}
