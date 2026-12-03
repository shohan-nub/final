import { canonicalUrl, siteName, siteOrigin, type IndexableRoute } from "./site-metadata";
import { contact, location, organizationDescription, phoneNumber, priceRange, serviceFacts, site, socialProfiles, whatsappUrl, type ServiceSlug } from "@/lib/site-config";

export const organizationId = `${siteOrigin}/#organization`;
export const founderId = `${canonicalUrl("/about")}#founder`;
export const contactEmail = contact.email;
export { organizationDescription };

const founder = {
  "@type": "Person",
  "@id": founderId,
  name: site.founder.name,
  jobTitle: site.founder.jobTitle,
  url: `${canonicalUrl("/about")}#founder`,
  worksFor: { "@id": organizationId },
  sameAs: [site.founder.profileUrl],
};

export const postalAddress = {
  "@type": "PostalAddress",
  streetAddress: location.office.streetAddress,
  addressLocality: location.office.addressLocality,
  addressCountry: location.office.addressCountry,
};

// Phone and WhatsApp appear only once they are filled in src/lib/site-config.ts.
const contactPoints = [
  { "@type": "ContactPoint", contactType: "sales", email: contact.email, url: canonicalUrl("/contact"), availableLanguage: "English", areaServed: location.areaServed, ...(phoneNumber ? { telephone: phoneNumber } : {}) },
  ...(whatsappUrl ? [{ "@type": "ContactPoint", contactType: "customer support", name: "WhatsApp", url: whatsappUrl, availableLanguage: "English" }] : []),
];

export const siteEntities = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": organizationId,
      name: siteName,
      alternateName: site.alternateName,
      url: canonicalUrl("/"),
      logo: new URL("/sparklab-mark-512.png", siteOrigin).href,
      image: new URL("/opengraph-image", siteOrigin).href,
      description: organizationDescription,
      slogan: site.tagline,
      foundingDate: String(site.foundingYear),
      founder,
      email: contact.email,
      ...(phoneNumber ? { telephone: phoneNumber } : {}),
      address: postalAddress,
      areaServed: location.areaServed,
      priceRange,
      contactPoint: contactPoints,
      ...(socialProfiles.length ? { sameAs: socialProfiles.map(profile => profile.url) } : {}),
      knowsAbout: ["AI automation", "n8n automation", "RAG chatbots", "AI agents", ...serviceFacts["ai-automation"].stack.filter(item => item !== "n8n" && item !== "RAG"), "Next.js web development", "Web application development", "Custom software development", "React Native mobile app development", "Capacitor"],
    },
    {
      "@type": "WebSite",
      "@id": `${siteOrigin}/#website`,
      name: siteName,
      url: canonicalUrl("/"),
      inLanguage: "en",
      publisher: { "@id": organizationId },
    },
    {
      "@type": "WebPage",
      "@id": `${siteOrigin}/#webpage`,
      url: canonicalUrl("/"),
      name: `${siteName} | Web Development & AI Automation Studio`,
      description: "SparkLab is a creative technology studio building websites, web applications, mobile apps, custom software, and AI-powered business automation.",
      isPartOf: { "@id": `${siteOrigin}/#website` },
      about: { "@id": organizationId },
      inLanguage: "en",
    },
  ],
};

export const founderEntity = { "@context": "https://schema.org", ...founder };

export type FaqItem = { question: string; answer: string };

export function faqEntity(items: readonly FaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(({ question, answer }) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };
}

/** Starting price (and stated upper bound) as an AggregateOffer in USD. */
export function serviceOffer(slug: ServiceSlug, url: string) {
  const { from, upTo } = serviceFacts[slug];
  return {
    "@type": "AggregateOffer",
    priceCurrency: "USD",
    lowPrice: from,
    ...(upTo ? { highPrice: upTo } : {}),
    url,
    description: `Starting from $${from.toLocaleString("en-US")} USD; final quote after scoping.`,
  };
}

export function serviceEntity({ path, name, description, serviceType, slug }: { path: IndexableRoute; name: string; description: string; serviceType: string; slug: ServiceSlug }) {
  const url = canonicalUrl(path);
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${url}#service`,
    url,
    name,
    serviceType,
    description,
    provider: { "@id": organizationId },
    areaServed: location.areaServed,
    offers: serviceOffer(slug, url),
  };
}

export function webPageEntity({ path, name, description, type = "WebPage" }: { path: IndexableRoute; name: string; description: string; type?: "WebPage" | "AboutPage" | "CollectionPage" }) {
  const url = canonicalUrl(path);
  return {
    "@context": "https://schema.org",
    "@type": type,
    "@id": `${url}#page`,
    url,
    name,
    description,
    isPartOf: { "@id": `${siteOrigin}/#website` },
    about: { "@id": organizationId },
    publisher: { "@id": organizationId },
    inLanguage: "en",
  };
}

// Safe serialization: "<" is escaped so content can never close the script element.
export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
