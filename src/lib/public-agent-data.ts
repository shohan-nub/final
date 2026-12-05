import type { Project } from "@/lib/portfolio/types";
import { services } from "@/app/services-data";
import { deliveryProcess } from "@/app/service-pages";
import { canonicalUrl, indexableRoutes } from "@/app/site-metadata";
import { contact, location, officeAddress, organizationDescription, phoneNumber, site, socialProfiles, whatsappUrl } from "@/lib/site-config";

export const mcpServerName = "angular-lavenderblush-chicken-20.hostingersite.com/sparklab-public";
export const mcpServerVersion = "1.0.0";
export const mcpServerDescription = "Read-only public business, service, portfolio, contact, and process information for SparkLab.";

export const publicServiceData = services.map(service => ({
  name: service.title,
  description: service.description,
  url: `${canonicalUrl("/services")}#${service.id}`,
  ...(service.price ? { startingPriceUsd: service.price.from } : {}),
}));

export function getDevelopmentProcess() {
  return deliveryProcess.map(step => ({ title: step.title, description: step.copy }));
}

export function agentPortfolio(projects: Project[]) {
  return projects.map(project => ({ slug: project.slug, title: project.title, category: project.displayLabel ?? "", description: project.description ?? project.cover?.altText ?? "", image: new URL(project.cover!.url!, canonicalUrl("/")).href, ...(project.liveUrl ? { liveUrl: project.liveUrl } : {}), ...(project.githubUrl ? { githubUrl: project.githubUrl } : {}) }));
}

export function getBusinessProfile() {
  return {
    name: site.name,
    alternateName: site.alternateName,
    description: organizationDescription,
    website: canonicalUrl("/"),
    founded: site.foundingYear,
    founder: site.founder.name,
    areaServed: location.areaServed,
    location: location.summary,
  };
}

export function getContactInformation() {
  return {
    email: contact.email,
    ...(phoneNumber ? { phone: phoneNumber } : {}),
    ...(whatsappUrl ? { whatsapp: whatsappUrl } : {}),
    office: officeAddress,
    areaServed: location.areaServed,
    contactPage: canonicalUrl("/contact"),
    profiles: socialProfiles.map(profile => ({ label: profile.label, url: profile.url })),
  };
}

export function getPublicPages() {
  return [
    ...indexableRoutes.map(path => ({ path, url: canonicalUrl(path) })),
    { path: "/llms.txt", url: new URL("/llms.txt", canonicalUrl("/")).href },
    { path: "/index.md", url: new URL("/index.md", canonicalUrl("/")).href },
  ];
}
