/**
 * SparkLab site facts: the single source of truth.
 *
 * Every public fact (brand, founder, location, services, prices, delivery time, contact
 * details, social profiles) is defined here once. Page metadata, JSON-LD, the footer, the
 * About, Contact, Services and FAQ pages, and /llms.txt + /llms-full.txt all import it.
 *
 * SOCIAL + CONTACT "READY BOXES"
 *   Paste a full profile URL (https://…) into any empty `social` field below, or a phone
 *   number in international format (e.g. "+8801XXXXXXXXX") into `contact.phone` or
 *   `contact.whatsapp`, then redeploy. Nothing else needs editing:
 *     - the footer "Follow us" icons (an icon is shown only when its URL is filled),
 *     - Organization `sameAs` and `contactPoint` in the JSON-LD,
 *     - the Contact page ("Chat on WhatsApp" link, phone),
 *     - /llms.txt and /llms-full.txt
 *   all update automatically. Leave a value as "" to hide it everywhere.
 *
 * Do not add facts here that are not verified by the owner.
 */

export const site = {
  name: "SparkLab",
  alternateName: "Spark.lab",
  tagline: "creative technology and AI automation studio",
  foundingYear: 2020,
  // Began as a logo and brand design studio, then grew into web, apps and AI automation.
  history: "SparkLab began in 2020 as a logo and brand design studio and grew into web development, apps and AI automation.",
  founder: { name: "Abid Nion", jobTitle: "Founder", profileUrl: "https://www.fiverr.com/abid_nion" },
  team: "a team of full-stack developers and automation engineers",
  audience: "clients worldwide",
} as const;

export const location = {
  summary: "Bangladesh-based",
  team: "The team works remotely from Dhaka, Bangladesh.",
  office: {
    streetAddress: "2nd Floor, Bornaly City Center, Near Shapla Square, Gangnapur",
    addressLocality: "Mymensingh",
    addressCountry: "BD",
    countryName: "Bangladesh",
  },
  areaServed: "Worldwide",
} as const;

export const officeAddress = `${location.office.streetAddress}, ${location.office.addressLocality}, ${location.office.countryName}`;

export const delivery = {
  short: "typically 2–3 weeks",
  sentence: "Projects typically take 2–3 weeks, depending on scope.",
} as const;

export const pricing = {
  currency: "USD",
  note: "Prices are starting points in USD; the final quote is confirmed after scoping. Pricing in BDT is available on request.",
} as const;

export type ServiceSlug = "ai-automation" | "web-development" | "mobile-apps" | "custom-software";
export type ServiceFact = {
  slug: ServiceSlug;
  name: string;
  /** Starting price in USD. */
  from: number;
  /** Upper bound in USD, only where the owner has stated one. */
  upTo?: number;
  stack: readonly string[];
};

export const serviceFacts: Record<ServiceSlug, ServiceFact> = {
  "ai-automation": { slug: "ai-automation", name: "AI automation", from: 2500, stack: ["n8n", "Ollama (local LLMs)", "Gemini", "OpenAI", "RAG", "pgvector"] },
  "web-development": { slug: "web-development", name: "Website development", from: 2000, stack: ["Next.js", "React", "TypeScript", "Tailwind CSS", "Node.js"] },
  "mobile-apps": { slug: "mobile-apps", name: "Mobile app development", from: 6000, stack: ["React Native", "Capacitor (alternative path)"] },
  "custom-software": { slug: "custom-software", name: "Custom software and web apps", from: 8000, upTo: 40000, stack: ["Next.js", "React", "TypeScript", "Node.js"] },
};

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export const formatUsd = (amount: number) => usd.format(amount);
/** "from $2,500" / "from $8,000 (large projects up to about $40,000)" */
export function priceText({ from, upTo }: ServiceFact) {
  return `from ${formatUsd(from)}` + (upTo ? ` (large projects up to about ${formatUsd(upTo)})` : "");
}
export const lowestPrice = Math.min(...Object.values(serviceFacts).map(service => service.from));
export const priceRange = `From ${formatUsd(lowestPrice)} USD`;

export const contact = {
  email: "heysparklab@gmail.com",
  /** International format, e.g. "+8801XXXXXXXXX". Empty = hidden everywhere. */
  phone: "",
  /** WhatsApp number in international format. Empty = hidden everywhere. */
  whatsapp: "",
} as const;

/** Full profile URLs. Empty = hidden everywhere. */
export const social = {
  facebook: "",
  x: "",
  linkedin: "",
  github: "",
  instagram: "",
  youtube: "",
} as const;

export type SocialKey = keyof typeof social;
export const socialLabels: Record<SocialKey, string> = {
  facebook: "Facebook", x: "X (Twitter)", linkedin: "LinkedIn", github: "GitHub", instagram: "Instagram", youtube: "YouTube",
};

const isUrl = (value: string) => /^https:\/\/\S+$/.test(value.trim());
/** Filled social profiles only, in display order. */
export const socialProfiles = (Object.keys(social) as SocialKey[])
  .filter(key => isUrl(social[key]))
  .map(key => ({ key, label: socialLabels[key], url: social[key].trim() }));

const digits = (value: string) => value.replace(/[^\d]/g, "");
/** wa.me link, or null while the WhatsApp number is empty. */
export const whatsappUrl = digits(contact.whatsapp) ? `https://wa.me/${digits(contact.whatsapp)}` : null;
export const phoneNumber = digits(contact.phone) ? contact.phone.trim() : null;

/** Portfolio framing. Client work is confidential: no client names, case studies, testimonials or counts. */
export const portfolio = {
  statement: "Client work is confidential; we share details under NDA on request.",
  // Generic capability summaries, supported by the studio's own design gallery.
  capabilities: [
    { title: "Website design", summary: "Custom, responsive website designs for businesses." },
    { title: "Brand and visual identity", summary: "Identity systems: wordmarks, symbols, colour palettes and brand applications. SparkLab began as a logo and brand design studio." },
    { title: "Digital products and app interfaces", summary: "Mobile screens, app icons and product previews for digital products." },
    { title: "Logo design", summary: "Logos and brand marks." },
  ],
} as const;

/** One description, reused by metadata, JSON-LD and llms.txt so the entity reads the same everywhere. */
export const organizationDescription = `${site.name} is a ${location.summary} ${site.tagline}, founded in ${site.foundingYear}. It builds AI automation with n8n, RAG chatbots and AI agents, Next.js websites, web apps and custom software, and React Native mobile apps for ${site.audience}.`;
