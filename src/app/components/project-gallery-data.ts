import assets from '../../../public/creative-portfolio-gallery/sources.json';

type Effect = "tilt" | "depth" | "prism" | "fold" | "layers" | "contour" | "light";

const projectEntries = [
  { id: "iluf-website", title: "ILUF", category: "Website design", effect: "tilt", alt: "ILUF homepage with curved architectural forms" },
  { id: "huse-identity", title: "Huse", category: "Brand identity", effect: "depth", alt: "Orange and black Huse identity board with a wordmark, app icon, and screen mockups" },
  { id: "soltek-identity", title: "Soltek", category: "Brand identity", effect: "prism", alt: "Soltek brand applications in yellow and black" },
  { id: "nexr-identity", title: "Nexr", category: "Digital product", effect: "fold", alt: "Green Nexr wordmark and brand patterns with smartwatch and phone mockups" },
  { id: "sentra-identity", title: "Sentra", category: "Digital product", effect: "layers", alt: "Sentra violet mobile screens, app icons, and product previews" },
  { id: "rivora-logo", title: "Rivora", category: "Logo design", effect: "contour", alt: "Rivora’s orange symbol and dark wordmark on a pale background with an orange glow" },
  { id: "sleep-plugg-logo", title: "Sleep Plugg", category: "Logo design", effect: "light", alt: "The Sleep Plugg wordmark on a blue and violet background" },
  { id: "airfi-identity", title: "AirFi", category: "Brand identity", effect: "layers", alt: "AirFi identity board with a pink and violet palette, wordmarks, and app icon mockups" },
  { id: "airfi-logo", title: "AirFi", category: "Logo design", effect: "light", alt: "White AirFi logo on a violet background" },
  { id: "echo-identity", title: "Echo", category: "Mobile application", effect: "tilt", alt: "Echo violet identity board with its logo, mobile app preview, and promotional artwork" },
  { id: "solbex-identity", title: "Solbex", category: "Brand identity", effect: "layers", alt: "Solbex brand board with a purple symbol, tote bag, and interface mockup" },
  { id: "payland-identity", title: "Payland", category: "Brand identity", effect: "tilt", alt: "Payland payment brand board with green product screens, symbols, and signage" },
  { id: "quantumcore-identity", title: "QuantumCore", category: "Visual identity", effect: "layers", alt: "QuantumCore identity board with blue website, digital, and print collateral" },
  { id: "soltex-profile", title: "Soltex", category: "Visual identity", effect: "light", alt: "Soltex social brand profile in orange and black" },
] satisfies { id: string; title: string; category: string; effect: Effect; alt: string }[];

export function assetPath(id: string) {
  const asset = assets.find((entry) => entry.id === id);
  if (!asset) throw new Error(`Missing portfolio artwork: ${id}`);
  return `/creative-portfolio-gallery/${asset.file}`;
}

export const projects = projectEntries.map((project) => ({ ...project, src: assetPath(project.id) }));
export type GalleryProject = (typeof projects)[number] & {
  slug: string;
  originalSrc: string;
  originalAlt: string;
  href: string | null;
};
