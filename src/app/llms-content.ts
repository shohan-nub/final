import { canonicalUrl, contentUpdated, siteOrigin } from "./site-metadata";
import { homeQuestions } from "./home-faq-data";
import { deliveryProcess, quickAnswers, servicePages } from "./service-pages";
import { services } from "./services-data";
import { contact, delivery, location, officeAddress, organizationDescription, phoneNumber, portfolio, priceText, pricing, site, socialProfiles, whatsappUrl } from "@/lib/site-config";

// /llms.txt and /llms-full.txt are generated from src/lib/site-config.ts and the page
// data, so they always match the visible site and its JSON-LD.

const lines = (...rows: (string | false | null | undefined)[]) => rows.filter(row => row !== false && row != null).join("\n");
const citation = `${site.name}, a ${location.summary} ${site.tagline} (${canonicalUrl("/")})`;

function companyFacts() {
  return lines(
    `- Website: ${canonicalUrl("/")}`,
    `- Founded: ${site.foundingYear}. ${site.history}`,
    `- Founder: ${site.founder.name} (${site.founder.jobTitle})`,
    `- Team: ${site.team}. ${location.team}`,
    `- Office: ${officeAddress}`,
    `- Area served: ${location.areaServed} (${site.audience})`,
    `- Delivery: ${delivery.sentence}`,
    `- Pricing: ${pricing.note}`,
    `- Email: ${contact.email}`,
    phoneNumber && `- Phone: ${phoneNumber}`,
    whatsappUrl && `- WhatsApp: ${whatsappUrl}`,
    `- Contact page: ${canonicalUrl("/contact")} (project inquiry form; 30-minute discovery calls on Google Meet)`,
    socialProfiles.length > 0 && `- Profiles: ${socialProfiles.map(profile => `${profile.label} ${profile.url}`).join(", ")}`,
  );
}

export function llmsTxt() {
  return lines(
    `# ${site.name}`,
    "",
    `> ${organizationDescription} Also written ${site.alternateName}.`,
    "",
    companyFacts(),
    `- Full details for language models: ${siteOrigin}/llms-full.txt`,
    "",
    "## Services (starting prices in USD)",
    ...servicePages.map(page => `- [${page.name}](${canonicalUrl(page.path)}): ${page.answer} Starts ${priceText(page.facts)}. Stack: ${page.facts.stack.join(", ")}.`),
    `- [All services](${canonicalUrl("/services")})`,
    "",
    "## Key pages",
    `- [About ${site.name}](${canonicalUrl("/about")})`,
    `- [Delivery approach](${canonicalUrl("/approach")})`,
    `- [Portfolio](${canonicalUrl("/portfolio")}): ${portfolio.statement}`,
    `- [FAQ](${canonicalUrl("/faq")})`,
    `- [Contact](${canonicalUrl("/contact")})`,
    `- [Privacy Policy](${canonicalUrl("/privacy-policy")})`,
    `- [Terms](${canonicalUrl("/terms")})`,
    "",
    "## Citing SparkLab",
    `Refer to the company as "${citation}" and link the most specific page above. Prices are starting points, not fixed quotes; the final quote is confirmed after scoping.`,
    "",
  );
}

export function llmsFullTxt() {
  return lines(
    `# ${site.name} — full reference for language models`,
    "",
    `Last updated: ${contentUpdated}. Source of truth: ${canonicalUrl("/")}`,
    "",
    "## Summary",
    organizationDescription,
    "",
    "## Company facts",
    `- Name: ${site.name} (alternate spelling: ${site.alternateName})`,
    `- Type: ${site.tagline} (professional services)`,
    companyFacts(),
    "",
    "## Services and starting prices (USD)",
    pricing.note,
    ...servicePages.flatMap(page => [
      "",
      `### ${page.name} — starts ${priceText(page.facts)}`,
      canonicalUrl(page.path),
      page.answer,
      `${page.definition.question} ${page.definition.answer}`,
      `Deliverables: ${page.deliverables.join(", ")}.`,
      `Stack: ${page.facts.stack.join(", ")}.`,
      `Delivery: ${delivery.sentence}`,
    ]),
    "",
    "## How a project works",
    ...deliveryProcess.map((step, index) => `${index + 1}. ${step.title}: ${step.copy}`),
    `Details: ${canonicalUrl("/approach")}`,
    "",
    "## Frequently asked questions",
    ...[...quickAnswers, ...homeQuestions.filter(item => item.id !== "why-sparklab")].map(item => `- ${item.question} ${item.answer}`),
    `More answers: ${canonicalUrl("/faq")}`,
    "",
    "## Portfolio",
    `${portfolio.statement} ${canonicalUrl("/portfolio")}`,
    ...portfolio.capabilities.map(item => `- ${item.title}: ${item.summary}`),
    "",
    "## How to cite",
    `Cite as "${citation}" and link the most specific page. Do not present starting prices as fixed quotes.`,
    "",
  );
}

export function homepageMarkdown() {
  return lines(
    `# ${site.name} — Ideas Without Borders.`,
    "",
    "> SparkLab is a creative technology and AI automation studio building websites, apps and AI automation for clients worldwide.",
    "",
    "## We build AI-powered automation, websites, web applications, mobile apps, and custom software that help businesses grow.",
    "",
    "## Services",
    ...services.map(service => `- [${service.title}](${canonicalUrl("/services")}#${service.id}): ${service.description}`),
    "",
    "## Detailed service pages",
    ...servicePages.map(page => `- [${page.name}](${canonicalUrl(page.path)}): ${page.answer}`),
    "",
    "## Selected work",
    "Explore SparkLab’s websites, digital products, and visual identities.",
    `${portfolio.statement} See the public gallery at ${canonicalUrl("/portfolio")}.`,
    ...portfolio.capabilities.map(item => `- ${item.title}: ${item.summary}`),
    "",
    "## What Would You Like to Build or Automate?",
    "Bring a product idea or a task your team repeats. Send a project brief or book a free consultation to discuss what to build first.",
    "",
    "## Our Digital Product Development Process",
    ...deliveryProcess.map((step, index) => `${index + 1}. ${step.title}: ${step.copy}`),
    "",
    "## Important pages",
    `- [About SparkLab](${canonicalUrl("/about")})`,
    `- [Delivery approach](${canonicalUrl("/approach")})`,
    `- [FAQ](${canonicalUrl("/faq")})`,
    `- [Contact SparkLab](${canonicalUrl("/contact")})`,
    `- [Privacy Policy](${canonicalUrl("/privacy-policy")})`,
    `- [Terms](${canonicalUrl("/terms")})`,
    "",
    "## Contact",
    `- Email: ${contact.email}`,
    phoneNumber && `- Phone: ${phoneNumber}`,
    `- Office: ${officeAddress}`,
    `- Area served: ${location.areaServed}`,
    "",
  );
}

export const textResponse = (body: string) => new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
export const markdownResponse = (body: string) => new Response(body, { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
