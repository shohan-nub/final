import "server-only";

// Client work is confidential. Everything public (markup, client JavaScript, API responses)
// uses generic gallery keys (work-01 …). Data saved before the rename still uses the original
// slot ids: the keys of site_settings.visual_overrides, Storage paths under site-visuals/<id>/,
// the verified originals and project slugs. This server-only map translates at the data
// boundary so those rows keep working without being edited.
const storageIds: Record<string, string> = {
  "work-01": "iluf-website",
  "work-02": "huse-identity",
  "work-03": "soltek-identity",
  "work-04": "nexr-identity",
  "work-05": "sentra-identity",
  "work-06": "rivora-logo",
  "work-07": "sleep-plugg-logo",
  "work-08": "airfi-identity",
  "work-09": "airfi-logo",
  "work-10": "echo-identity",
  "work-11": "solbex-identity",
  "work-12": "payland-identity",
  "work-13": "quantumcore-identity",
  "work-14": "soltex-profile",
};
const publicIds = new Map(Object.entries(storageIds).map(([publicId, storageId]) => [storageId, publicId]));

/** Public slot id → the id stored in Supabase rows and Storage paths. */
export const storageSlotId = (id: string) => storageIds[id] ?? id;
/** Stored id → public slot id. */
export const publicSlotId = (id: string) => publicIds.get(id) ?? id;
