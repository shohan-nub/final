import "server-only";

import { portfolioBucket } from "../../supabase/server";
import { PublishedVisualRepository, managedVisualPath } from "../repositories/published-visuals";
import { LocalVisualRepository, SiteStorageRepository, visualFileName, type StoredVisual } from "../repositories/visual-assets";
import { getVisualSlot, visualSlots, type VisualOverride, type VisualOverrides, type VisualSlot } from "../visual-slots";
import { createPortfolioServices } from "./index";
import { safeHttpsUrl } from "./errors";
import { manage, ManagementError } from "./management-errors";
import { optionalText, requiredText, validateProjectUrl } from "./management-validation";
import { mediaExtension } from "./media-upload";
import { getPublicVisualManifest } from "../public-cache";
import { publicSlotId, storageSlotId } from "../repositories/storage-slot-ids";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function directVideo(value: string | null) {
  const url = safeHttpsUrl(value);
  return url && /\.mp4$/i.test(new URL(url).pathname) ? url : null;
}

function sanitize(slot: VisualSlot, input: unknown): StoredVisual {
  const { object, external, bucket, alt, href } = record(input);
  const validObject = typeof object === "string" && object.trim() === object && visualFileName.test(object)
    && object.endsWith(".mp4") === (slot.kind === "video") ? object : undefined;
  return {
    object: validObject,
    bucket: slot.section === "work" && bucket === true ? true : undefined,
    external: slot.kind === "video" && typeof external === "string" && external.length <= 2048
      ? directVideo(external) ?? undefined : undefined,
    alt: slot.section === "work" && typeof alt === "string" ? alt.trim().slice(0, 300) || undefined : undefined,
    href: slot.section === "work" && (href === null || typeof href === "string" && href.length <= 2048)
      ? safeHttpsUrl(href) : undefined,
  };
}

function bucketDefaults(slot: VisualSlot, url: string | undefined): VisualOverride {
  return slot.projectSlug ? { bucketChoice: url } : { url };
}

async function verifiedUrls(storage: SiteStorageRepository) {
  return storage.getVerifiedUrls().catch(() => new Map<string, string>());
}

export class PublicVisualService {
  constructor(
    private readonly storage = new SiteStorageRepository(),
    private readonly projects = (slugs: readonly string[]) => createPortfolioServices().projects.getPublishedVisuals(slugs),
    private readonly published = getPublicVisualManifest,
    private readonly getSigner?: () => ReturnType<typeof portfolioBucket>,
  ) {}

  /**
   * Visitors get only name-free data for the confidential work gallery: no saved alt text, no
   * Storage-original links, and covers through a neutral site URL. Signed-in admins (`admin`)
   * also get the editing fields the Admin Panel needs.
   */
  async get({ admin = false } = {}): Promise<VisualOverrides> {
    const projectSlugs = visualSlots.flatMap(slot => slot.projectSlug ? [storageSlotId(slot.projectSlug)] : []);
    const [projectResult, urls, stored] = await Promise.all([
      Promise.resolve().then(() => this.projects(projectSlugs)).catch(() => []),
      verifiedUrls(this.storage),
      Promise.resolve().then(this.published).catch(() => ({} as Record<string, StoredVisual>)),
    ]);
    const safe = Object.fromEntries(visualSlots.map(slot => [slot.id, sanitize(slot, stored[slot.id])]));
    const paths = visualSlots.flatMap(slot => safe[slot.id].object ? [managedVisualPath(slot.id, safe[slot.id].object!)] : []);
    const replaced = paths.length ? await this.storage.signPublished(paths, this.getSigner).catch(() => new Map<string, string>()) : new Map<string, string>();
    const projects = new Map(projectResult.map(project => [publicSlotId(project.slug), project]));
    const result: VisualOverrides = {};
    for (const slot of visualSlots) {
      const project = slot.projectSlug ? projects.get(slot.projectSlug) : undefined;
      const defaults = bucketDefaults(slot, urls.get(slot.id));
      const entry = safe[slot.id];
      const value: VisualOverride = {
        ...defaults,
        url: (entry.object ? replaced.get(managedVisualPath(slot.id, entry.object)) : undefined)
          ?? entry.external ?? (entry.bucket ? defaults.bucketChoice : defaults.url),
        alt: entry.alt, href: entry.href === undefined ? project?.liveUrl : entry.href,
        customized: Object.values(entry).some(value => value !== undefined),
      };
      result[slot.id] = admin || slot.section !== "work" ? value : {
        // A saved object can outlive its Storage file. Only advertise resolvable
        // covers; otherwise the gallery keeps its existing bundled artwork.
        url: entry.object && replaced.has(managedVisualPath(slot.id, entry.object)) ? coverUrl(slot.id, entry.object)
          : entry.bucket && defaults.bucketChoice ? coverUrl(slot.id, "original") : undefined,
        href: value.href, customized: value.customized,
      };
    }
    return result;
  }

  /** Fetches a published work cover server-side for /api/site-visuals/file/<slot>/<file>. */
  async coverFile(id: string, file: string) {
    const slot = getVisualSlot(id);
    if (!slot || slot.section !== "work") return null;
    const stored = await Promise.resolve().then(this.published).catch(() => ({} as Record<string, StoredVisual>));
    const entry = sanitize(slot, stored[slot.id]);
    let url: string | undefined;
    if (file === "original" && entry.bucket) url = (await verifiedUrls(this.storage)).get(slot.id);
    else if (entry.object && file === entry.object) {
      const path = managedVisualPath(slot.id, file);
      url = (await this.storage.signPublished([path], this.getSigner).catch(() => new Map<string, string>())).get(path);
    }
    if (!url) return null;
    const response = await fetch(url, { cache: "no-store" });
    return response.ok && response.body ? response : null;
  }
}

function coverUrl(id: string, object: string) {
  return `/api/site-visuals/file/${id}/${object}`;
}

function uploadedUrl(id: string, object: string) {
  return `/api/site-visuals/file/${id}/${object}`;
}

type VisualStore = Pick<LocalVisualRepository, "get" | "list"> & {
  save(id: string, entry: StoredVisual, upload?: { file: Blob; extension: string }, expected?: StoredVisual): Promise<StoredVisual>;
};

export class LocalVisualService {
  constructor(
    private readonly repository = new LocalVisualRepository(),
    private readonly storage = new SiteStorageRepository(),
  ) {}

  async get(): Promise<VisualOverrides> {
    const [stored, urls] = await Promise.all([this.repository.list(), verifiedUrls(this.storage)]);
    return Object.fromEntries(visualSlots.map(slot => {
      const entry = sanitize(slot, stored[slot.id]);
      const defaults = bucketDefaults(slot, urls.get(slot.id));
      return [slot.id, {
        ...defaults,
        url: entry.object ? uploadedUrl(slot.id, entry.object) : entry.external ?? (entry.bucket ? defaults.bucketChoice : defaults.url),
        alt: entry.alt,
        href: entry.href,
        customized: Object.values(entry).some(value => value !== undefined),
      }];
    }));
  }

  save(fields: FormData) {
    return manage(async () => {
      const entry = await saveVisual(fields, this.repository);
      if (fields.get("intent") === "restore") return {};
      const id = String(fields.get("slot"));
      return { url: entry.object ? uploadedUrl(id, entry.object) : entry.external, alt: entry.alt, href: entry.href };
    });
  }

  file(id: string, file: string) {
    return getVisualSlot(id) ? this.repository.file(id, file) : Promise.resolve(null);
  }
}

async function saveVisual(fields: FormData, repository: VisualStore) {
  const id = fields.get("slot");
  const slot = typeof id === "string" ? getVisualSlot(id) : undefined;
  if (!slot) throw new ManagementError("INVALID_INPUT", "Choose an existing visual.");
  if (fields.get("intent") === "restore") {
    await repository.save(slot.id, {});
    return {};
  }
  if (fields.get("intent") !== "save") throw new ManagementError("INVALID_INPUT", "Choose a save operation.");

  const file = fields.get("file");
  const external = fields.get("external");
  const bucket = fields.get("source") === "bucket";
  const expected = await repository.get(slot.id);
  const current = sanitize(slot, expected);
  const entry = { ...current };
  let upload: { file: Blob; extension: string } | undefined;
  if (bucket) {
    if (slot.section !== "work" || file !== null || external !== null) {
      throw new ManagementError("INVALID_INPUT", "Choose the verified original for this cover.");
    }
    entry.bucket = true;
    entry.object = undefined;
  } else if (file !== null) {
    if (typeof file === "string" || external !== null) {
      throw new ManagementError("INVALID_INPUT", "Provide either one file or one video link.");
    }
    upload = { file, extension: await mediaExtension(file, slot.kind === "video") };
    entry.external = undefined;
    entry.bucket = undefined;
  } else if (external !== null) {
    if (slot.kind !== "video" || typeof external !== "string") throw new ManagementError("INVALID_INPUT", "This slot requires an image file.");
    const url = directVideo(optionalText(external, "Video URL", 2048));
    if (!url) throw new ManagementError("INVALID_INPUT", "Enter a direct HTTPS link to an MP4 video.");
    entry.external = url;
    entry.object = undefined;
  }
  if (slot.section === "work") {
    const alt = fields.get("alt");
    const href = fields.get("href");
    entry.alt = requiredText(typeof alt === "string" ? alt : "", "Image alt text", 300);
    if (typeof href !== "string") throw new ManagementError("INVALID_INPUT", "Enter a project link or leave it blank.");
    entry.href = validateProjectUrl(href, "Live URL");
  } else if (!upload && external === null) {
    throw new ManagementError("INVALID_INPUT", "Choose a replacement file or a supported video link.");
  }
  return repository.save(slot.id, entry, upload, expected);
}

export async function createVisualManagementService() {
  const { getAdminSession } = await import("../../supabase/session");
  const session = await getAdminSession();
  if (!session) return null;
  const repository = new PublishedVisualRepository(session.client);
  return { save: (fields: FormData) => manage(() => saveVisual(fields, repository)) };
}
