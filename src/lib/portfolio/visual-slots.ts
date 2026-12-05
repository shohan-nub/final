import { projects } from "../../app/components/project-gallery-data";
import services from "../../app/components/seo-geo-services.json";

export type VisualSlot = {
  id: string;
  label: string;
  section: "work" | "video" | "seo" | "booking";
  kind: "image" | "video";
  defaultUrl: string;
  projectSlug?: string;
  alt?: string;
};

export const carouselSlot = (image: string) => "visibility-" + image.replace(/\.webp$/, "");
export const bookingPortraitSlot = "booking-portrait";
export const bookingPortraitPath = "/Confident Studio Portrait with Orange Emblem .png";
export const showreelSlot = "creative-showreel";
export const aiBackgroundSlot = "services-ai-background";
export const overviewVideoSlot = "services-overview-loop";

export const visualSlots: readonly VisualSlot[] = [
  ...projects.map(project => ({
    id: project.key, label: project.title + " · " + project.category, section: "work" as const,
    kind: "image" as const, defaultUrl: project.src, projectSlug: project.key, alt: project.alt,
  })),
  { id: showreelSlot, label: "Creative showreel", section: "video", kind: "video", defaultUrl: "/card5.mp4" },
  { id: aiBackgroundSlot, label: "AI card background", section: "video", kind: "video", defaultUrl: "" },
  { id: overviewVideoSlot, label: "Service overview loop", section: "video", kind: "video", defaultUrl: "/creative-loop.mp4" },
  { id: bookingPortraitSlot, label: "Booking portrait", section: "booking", kind: "image", defaultUrl: bookingPortraitPath,
    alt: "Studio portrait of a person wearing a black blazer and a shirt with the orange SparkLab emblem" },
  ...services.map(service => ({
    id: carouselSlot(service.image), label: service.title, section: "seo" as const, kind: "image" as const,
    defaultUrl: `/seo-geo-showcase/${service.image}?v=${service.imageVersion}`, alt: service.alt,
  })),
];

const slots = new Map(visualSlots.map(slot => [slot.id, slot]));
export const getVisualSlot = (id: string) => slots.get(id);
export const visualChangeEvent = "sparklab-site-visuals";
export const visualExpirySeconds = 300;

export type VisualOverride = { url?: string; bucketChoice?: string; customized?: boolean; alt?: string; href?: string | null };
export type VisualOverrides = Record<string, VisualOverride>;
