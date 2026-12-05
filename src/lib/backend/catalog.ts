import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { getDatabase } from "@/db";
import { mediaAssets, projectMedia, projects, siteMediaSlots } from "@/db/schema";
import type { Project, ProjectDetails } from "@/lib/portfolio/types";
import type { VisualOverrides } from "@/lib/portfolio/visual-slots";
import { getVisualSlot } from "@/lib/portfolio/visual-slots";
import { mediaStorage } from "./storage";

const publicPath = mediaStorage.publicUrl;

export async function listPublicProjects(): Promise<Project[]> {
  const rows = await getDatabase().select({ project: projects, media: mediaAssets }).from(projects)
    .innerJoin(mediaAssets, eq(projects.coverMediaId, mediaAssets.id))
    .where(and(eq(projects.isPublished, true), eq(mediaAssets.visibility, "public"), eq(mediaAssets.status, "ready"), eq(mediaAssets.kind, "image")))
    .orderBy(asc(projects.sortOrder), asc(projects.id));
  return rows.filter(({ media }) => publicPath(media.publicPath)).map(({ project, media }) => ({
    id: project.publicKey, slug: project.slug, title: project.title, description: project.description,
    displayLabel: project.displayLabel, technologies: [], category: null,
    cover: { url: publicPath(media.publicPath), altText: project.coverAlt },
    liveUrl: project.liveUrl, githubUrl: project.githubUrl, sortOrder: project.sortOrder,
    publishedAt: project.publishedAt!.replace(" ", "T") + "Z",
  }));
}

export async function readPublicProject(slug: string): Promise<ProjectDetails | null> {
  const project = (await listPublicProjects()).find(p => p.slug === slug);
  if (!project) return null;
  const rows = await getDatabase().select({ link: projectMedia, media: mediaAssets }).from(projectMedia)
    .innerJoin(projects, eq(projectMedia.projectId, projects.id))
    .innerJoin(mediaAssets, eq(projectMedia.mediaAssetId, mediaAssets.id))
    .where(and(eq(projects.slug, slug), eq(projects.isPublished, true), eq(mediaAssets.visibility, "public"), eq(mediaAssets.status, "ready")))
    .orderBy(asc(projectMedia.sortOrder), asc(projectMedia.id));
  return { ...project, media: rows.filter(r => publicPath(r.media.publicPath)).map(({ link, media }) => ({ id: link.id, kind: media.kind, altText: link.altText ?? media.altText, caption: link.caption, sortOrder: link.sortOrder, url: publicPath(media.publicPath) })) };
}

export async function readPublicVisuals(): Promise<VisualOverrides> {
  const result: VisualOverrides = {};
  for (const project of await listPublicProjects()) result[project.id] = { url: project.cover!.url!, alt: project.cover!.altText ?? undefined, href: project.liveUrl, customized: false };
  const rows = await getDatabase().select({ slot: siteMediaSlots, media: mediaAssets }).from(siteMediaSlots)
    .innerJoin(mediaAssets, eq(siteMediaSlots.mediaAssetId, mediaAssets.id))
    .where(and(eq(siteMediaSlots.isActive, true), eq(mediaAssets.visibility, "public"), eq(mediaAssets.status, "ready")));
  for (const { slot, media } of rows) { const url = publicPath(media.publicPath); const definition = getVisualSlot(slot.slotKey); if (url && definition?.kind === media.kind) result[slot.slotKey] = { url, alt: media.altText ?? undefined, customized: url !== definition.defaultUrl }; }
  return result;
}

export async function getPublicContent() {
  try {
    const [projects, visuals] = await Promise.all([listPublicProjects(), readPublicVisuals()]);
    return { projects, visuals, available: true };
  } catch {
    // Never resurrect a draft/deleted project from a repository fallback.
    // Media components retain their approved local fallback files.
    return { projects: [] as Project[], visuals: {} as VisualOverrides, available: false };
  }
}
