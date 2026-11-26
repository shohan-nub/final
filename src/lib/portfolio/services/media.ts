import "server-only";

import type { ManagedMediaRecord, MediaRepository } from "../repositories/media";
import type { ProjectRepository } from "../repositories/project";
import type { ManagedMedia, MediaMetadata, MediaUpload, StorageCleanup } from "../management-types";
import type { Project, ProjectMedia } from "../types";
import { safeHttpsUrl } from "./errors";
import { manage, ManagementError, requireRecord, requireUnchanged, toManagementError } from "./management-errors";
import { optionalText, requiredText, validateId, validateSortOrder } from "./management-validation";
import { uploadPath, type MediaFolder } from "./media-upload";

type CoverSource = { id: string; cover_path: string | null; cover_alt: string | null };
type MediaRecord = Awaited<ReturnType<MediaRepository["listByProject"]>>[number];

const pathPattern = /^projects\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/(cover|gallery|demo)\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}\.(webp|jpe?g|png|mp4)$/;
const expirySeconds = 300;
const folders = ["cover", "gallery", "demo"] as const;

function validatedPath(path: string | null, projectId: string, folder: MediaFolder) {
  const match = path?.match(pathPattern);
  if (!match || match[1] !== projectId || match[2] !== folder) return null;
  return (match[3] === "mp4") === (folder === "demo") ? path : null;
}

function folderFor(path: string, projectId: string) {
  if (typeof path !== "string" || path.trim() !== path) return undefined;
  return folders.find(folder => validatedPath(path, projectId, folder) !== null);
}

function managementPath(path: string | null, projectId: string, folder: MediaFolder) {
  return path && folderFor(path, projectId) === folder ? path : null;
}

function externalVideo(value: string | null) {
  const url = safeHttpsUrl(value);
  if (!url) return null;
  const providers = ["youtube.com", "www.youtube.com", "youtu.be", "www.youtube-nocookie.com",
    "vimeo.com", "www.vimeo.com", "player.vimeo.com"];
  const parsed = new URL(url);
  return !parsed.port && providers.includes(parsed.hostname) ? url : null;
}

function mediaPath(row: MediaRecord, projectId: string) {
  return validatedPath(row.storage_path, projectId, row.kind === "image" ? "gallery" : "demo");
}

function mediaKind(kind: string): ProjectMedia["kind"] {
  if (kind === "image" || kind === "video") return kind;
  throw new ManagementError("INVALID_INPUT", "Unsupported media type.");
}

function toManagedMedia(row: ManagedMediaRecord): ManagedMedia {
  return {
    id: row.id,
    projectId: row.project_id,
    kind: mediaKind(row.kind),
    storagePath: row.storage_path,
    externalUrl: row.external_url,
    altText: row.alt_text,
    caption: row.caption,
    sortOrder: row.sort_order,
  };
}

function metadataValues(metadata: MediaMetadata, kind: ProjectMedia["kind"]) {
  return {
    ...(metadata.altText !== undefined && {
      alt_text: kind === "image"
        ? requiredText(metadata.altText ?? "", "Image alt text", 300)
        : optionalText(metadata.altText, "Video alt text", 300),
    }),
    ...(metadata.caption !== undefined && { caption: optionalText(metadata.caption, "Caption", 1000) }),
  };
}

function cleanupPending(paths: string[], rescanProject?: true): StorageCleanup {
  return { status: "pending", paths, rescanProject, code: "STORAGE_FAILURE", message: "Storage cleanup is incomplete." };
}

export class MediaService {
  constructor(
    private readonly media: MediaRepository,
    private readonly projects: ProjectRepository,
  ) {}

  listManaged(projectId: string) {
    return manage(async () => (await this.media.listManaged(validateId(projectId, "Project"))).map(toManagedMedia));
  }

  async getCovers(projects: CoverSource[]): Promise<Map<string, Project["cover"]>> {
    const covers = projects.map(project => ({
      project,
      path: validatedPath(project.cover_path, project.id, "cover"),
    }));
    const urls = await this.sign(covers.map(cover => cover.path));
    return new Map(covers.map(({ project, path }) => [
      project.id,
      project.cover_path ? { altText: project.cover_alt, url: path ? urls.get(path) ?? null : null } : null,
    ]));
  }

  async getProjectMedia(projectId: string): Promise<ProjectMedia[]> {
    const records = await this.media.listByProject(projectId);
    const supported = records.filter((row): row is MediaRecord & { kind: ProjectMedia["kind"] } =>
      row.kind === "image" || row.kind === "video");
    const items = supported.map(row => ({ row, path: mediaPath(row, projectId) }));
    const urls = await this.sign(items.map(item => item.path));
    return items.map(({ row, path }) => ({
      id: row.id,
      kind: row.kind,
      altText: row.alt_text,
      caption: row.caption,
      sortOrder: row.sort_order,
      url: path ? urls.get(path) ?? null : row.kind === "video" ? externalVideo(row.external_url) : null,
    }));
  }

  uploadImage(projectId: string, upload: MediaUpload): Promise<ManagedMedia> {
    return this.upload(projectId, "image", upload);
  }

  uploadVideo(projectId: string, upload: MediaUpload): Promise<ManagedMedia> {
    return this.upload(projectId, "video", upload);
  }

  generateSignedUrl(projectId: string, asset: { mediaId: string } | { cover: true }): Promise<string> {
    return manage(async () => {
      const id = validateId(projectId, "Project");
      let path: string | null;
      if ("mediaId" in asset) {
        const record = await this.findMedia(id, asset.mediaId);
        path = managementPath(record.storage_path, id, mediaKind(record.kind) === "image" ? "gallery" : "demo");
      } else if (asset.cover === true) {
        const project = requireRecord(await this.projects.findById(id), "Project");
        path = managementPath(project.cover_path, id, "cover");
      } else {
        throw new ManagementError("INVALID_INPUT", "Provide a media ID or select the project cover.");
      }
      if (!path) throw new ManagementError("NOT_FOUND", "No managed Storage object was found for this asset.");
      return this.media.signPath(path, expirySeconds);
    });
  }

  deleteMedia(projectId: string, mediaId: string) {
    return manage(async () => {
      const id = validateId(projectId, "Project");
      const record = requireRecord(await this.media.delete(id, validateId(mediaId, "Media")), "Media");
      const path = managementPath(record.storage_path, id, record.kind === "video" ? "demo" : "gallery");
      return { id: record.id, cleanup: await this.cleanupPaths(id, path ? [path] : []) };
    });
  }

  updateMediaMetadata(projectId: string, mediaId: string, metadata: MediaMetadata): Promise<ManagedMedia> {
    return manage(async () => {
      const id = validateId(projectId, "Project");
      const media = await this.findMedia(id, mediaId);
      const values = metadataValues(metadata, mediaKind(media.kind));
      if (!Object.keys(values).length) throw new ManagementError("INVALID_INPUT", "Provide a media field to update.");
      return toManagedMedia(requireRecord(await this.media.update(id, media.id, values), "Media"));
    });
  }

  reorderProjectMedia(projectId: string, mediaId: string, sortOrder: number): Promise<ManagedMedia> {
    return manage(async () => {
      const id = validateId(projectId, "Project");
      const media = await this.findMedia(id, mediaId);
      const record = await this.media.update(id, media.id, { sort_order: validateSortOrder(sortOrder) });
      return toManagedMedia(requireRecord(record, "Media"));
    });
  }

  assignProjectCover(projectId: string, file: Blob, altText: string) {
    return manage(async () => {
      const id = validateId(projectId, "Project");
      const alt = requiredText(altText, "Cover alt text", 300);
      const path = await uploadPath(id, "cover", file);
      const project = requireRecord(await this.projects.findById(id), "Project");
      await this.uploadAndAttach(id, path, file, async () =>
        requireUnchanged(await this.projects.setCover(id, path, alt, project.cover_path)));
      const previous = managementPath(project.cover_path, id, "cover");
      return { projectId: id, cover: { path, altText: alt }, cleanup: await this.cleanupPaths(id, previous ? [previous] : []) };
    });
  }

  removeProjectCover(projectId: string) {
    return manage(async () => {
      const id = validateId(projectId, "Project");
      const project = requireRecord(await this.projects.findById(id), "Project");
      if (project.published_at !== null) {
        throw new ManagementError("CONFLICT", "Unpublish the project before removing its cover.");
      }
      requireUnchanged(await this.projects.setCover(id, null, null, project.cover_path));
      const previous = managementPath(project.cover_path, id, "cover");
      return { projectId: id, cleanup: await this.cleanupPaths(id, previous ? [previous] : []) };
    });
  }

  requireProjectCover(projectId: string, path: string | null, altText: string | null) {
    return manage(async () => {
      const cover = managementPath(path, projectId, "cover");
      if (!cover || !altText?.trim()) {
        throw new ManagementError("INVALID_INPUT", "A project needs a cover and alt text before publication.");
      }
      if (!await this.media.objectExists(cover)) {
        throw new ManagementError("INVALID_INPUT", "The project cover file is missing.");
      }
    });
  }

  retryCleanup(projectId: string, paths: string[]): Promise<StorageCleanup> {
    return manage(async () => {
      const id = validateId(projectId, "Project");
      if (paths.some(path => !folderFor(path, id))) {
        throw new ManagementError("INVALID_INPUT", "Every cleanup path must belong to the project.");
      }
      return this.cleanupPaths(id, paths);
    });
  }

  cleanupDeletedProject(projectId: string): Promise<StorageCleanup> {
    return manage(async () => {
      const id = validateId(projectId, "Project");
      const project = await this.projects.findById(id).catch(() => undefined);
      if (project === undefined) return cleanupPending([], true);
      if (project) {
        throw new ManagementError("CONFLICT", "Delete the project before cleaning up its Storage folder.");
      }
      const paths: string[] = [];
      let incomplete = false;
      for (const folder of folders) {
        const prefix = `projects/${id}/${folder}`;
        try {
          const names = await this.media.listObjectNames(prefix);
          paths.push(...names.map(name => `${prefix}/${name}`).filter(path => managementPath(path, id, folder)));
        } catch {
          incomplete = true;
        }
      }
      const cleanup = await this.cleanupPaths(id, paths);
      return incomplete ? cleanupPending(cleanup.status === "pending" ? cleanup.paths : [], true) : cleanup;
    });
  }

  private upload(projectId: string, kind: ProjectMedia["kind"], upload: MediaUpload): Promise<ManagedMedia> {
    return manage(async () => {
      const id = validateId(projectId, "Project");
      const metadata = metadataValues({ ...upload, altText: upload.altText ?? null }, kind);
      const order = validateSortOrder(upload.sortOrder === undefined ? 0 : upload.sortOrder);
      const path = await uploadPath(id, kind === "image" ? "gallery" : "demo", upload.file);
      requireRecord(await this.projects.findById(id), "Project");
      return this.uploadAndAttach(id, path, upload.file, async () => toManagedMedia(requireRecord(
        await this.media.create({ ...metadata, project_id: id, kind, storage_path: path, sort_order: order }), "Media",
      )));
    });
  }

  private async findMedia(projectId: string, mediaId: string) {
    return requireRecord(await this.media.findById(projectId, validateId(mediaId, "Media")), "Media");
  }

  private async uploadAndAttach<T>(projectId: string, path: string, file: Blob, attach: () => Promise<T>) {
    try {
      await this.media.uploadObject(path, file);
    } catch {
      throw new ManagementError("STORAGE_FAILURE", "Could not upload the media file.", cleanupPending([path]));
    }
    try {
      return await attach();
    } catch (error) {
      const failure = toManagementError(error);
      // A timed-out write may still commit. Defer cleanup until its outcome is known.
      const cleanup = failure.code === "DATABASE_FAILURE"
        ? cleanupPending([path])
        : await this.cleanupPaths(projectId, [path]);
      throw new ManagementError(failure.code, failure.message, cleanup);
    }
  }

  private async cleanupPaths(projectId: string, paths: string[]): Promise<StorageCleanup> {
    const pending: string[] = [];
    for (const path of new Set(paths)) {
      try {
        if (!await this.media.isPathReferenced(projectId, path, folderFor(path, projectId) === "cover")) {
          await this.media.removeObject(path);
        }
      } catch {
        pending.push(path);
      }
    }
    return pending.length ? cleanupPending(pending) : { status: "complete" };
  }

  private sign(paths: (string | null)[]) {
    return this.media.signPaths([...new Set(paths.filter(path => path !== null))], expirySeconds);
  }
}
