type Effect = "tilt" | "depth" | "prism" | "fold" | "layers" | "contour" | "light";

// Client work is confidential, so nothing rendered names a client or project.
// `key` is the generic public id used in markup, CSS, file names and visual slots. Data saved
// under the original ids is mapped server-side (src/lib/portfolio/repositories/storage-slot-ids.ts).
// Titles and alt text describe only what the artwork shows.
const projectEntries = [
  { key: "work-01", title: "Studio Website", category: "Website design", effect: "tilt", alt: "Website homepage with curved architectural forms" },
  { key: "work-02", title: "Brand Project", category: "Brand identity", effect: "depth", alt: "Orange and black identity board with a wordmark, app icon, and screen mockups" },
  { key: "work-03", title: "Energy Brand", category: "Brand identity", effect: "prism", alt: "Brand applications in yellow and black" },
  { key: "work-04", title: "Wearable Brand", category: "Digital product", effect: "fold", alt: "Green wordmark and brand patterns with smartwatch and phone mockups" },
  { key: "work-05", title: "Mobile Product", category: "Digital product", effect: "layers", alt: "Violet mobile screens, app icons, and product previews" },
  { key: "work-06", title: "Symbol & Mark", category: "Logo design", effect: "contour", alt: "An orange symbol and dark wordmark on a pale background with an orange glow" },
  { key: "work-07", title: "Wordmark", category: "Logo design", effect: "light", alt: "A wordmark on a blue and violet background" },
  { key: "work-08", title: "Brand Toolkit", category: "Brand identity", effect: "layers", alt: "Identity board with a pink and violet palette, wordmarks, and app icon mockups" },
  { key: "work-09", title: "Logo Mark", category: "Logo design", effect: "light", alt: "White logo on a violet background" },
  { key: "work-10", title: "App Brand", category: "Mobile application", effect: "tilt", alt: "Violet identity board with a logo, mobile app preview, and promotional artwork" },
  { key: "work-11", title: "Tech Brand", category: "Brand identity", effect: "layers", alt: "Brand board with a purple symbol, tote bag, and interface mockup" },
  { key: "work-12", title: "Payment Brand", category: "Brand identity", effect: "tilt", alt: "Payment brand board with green product screens, symbols, and signage" },
  { key: "work-13", title: "Identity System", category: "Visual identity", effect: "layers", alt: "Identity board with blue website, digital, and print collateral" },
  { key: "work-14", title: "Social Profile", category: "Visual identity", effect: "light", alt: "Social brand profile in orange and black" },
] satisfies { key: string; title: string; category: string; effect: Effect; alt: string }[];

// Generic file names in public/creative-portfolio-gallery (no client names in URLs).
const files: Record<string, string> = {
  ...Object.fromEntries(projectEntries.map(project => [project.key, `${project.key}.webp`])),
  "work-03-detail": "work-03-detail.webp",
};

export function assetPath(id: string) {
  const file = files[id];
  if (!file) throw new Error(`Missing portfolio artwork: ${id}`);
  return `/creative-portfolio-gallery/${file}`;
}

export const projects = projectEntries.map((project) => ({ ...project, src: assetPath(project.key) }));
export type GalleryProject = (typeof projects)[number] & {
  slug: string;
  originalSrc: string;
  originalAlt: string;
  href: string | null;
};
