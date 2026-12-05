import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import { randomUUID } from "node:crypto";
import { asc, desc, eq, like, or } from "drizzle-orm";
import { z } from "zod";
import { getDatabase } from "@/db";
import { auditLogs, contactInquiries, mediaAssets, projectMedia, projects, siteMediaSlots } from "@/db/schema";
import { aiBackgroundSlot, getVisualSlot } from "@/lib/portfolio/visual-slots";
import { AdminError, nowSql } from "./admin";

const slug = z.string().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const safeUrl = z.string().max(2048).url().refine(value => { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password; }).nullable();
export const projectInput = z.object({
  publicKey: slug.max(64), slug, title: z.string().trim().min(1).max(160),
  description: z.string().max(10000).nullable().default(null), displayLabel: z.string().max(160).nullable().default(null),
  coverMediaId: z.uuid().nullable().default(null), coverAlt: z.string().trim().min(1).max(300),
  liveUrl: safeUrl.default(null), githubUrl: safeUrl.default(null), sortOrder: z.int().min(-100000).max(100000).default(0),
  isPublished: z.boolean().default(false),
}).strict();
const projectPatch = projectInput.partial().extend({ version: z.int().positive() }).strict();
export function parseProjectUpdate(body: unknown) {
  const parsed = parse(projectPatch, body);
  // Zod 4 applies inner defaults even within partial schemas. A PATCH must
  // preserve omitted fields rather than clearing the cover or resetting order.
  const patch = Object.fromEntries(Object.entries(parsed).filter(([key]) => key !== "version" && Object.prototype.hasOwnProperty.call(body, key))) as Partial<z.infer<typeof projectInput>>;
  return { version: parsed.version, patch };
}
const galleryInput = z.object({ version: z.int().positive(), media: z.array(z.object({ mediaAssetId: z.uuid(), altText: z.string().max(300).nullable().default(null), caption: z.string().max(1000).nullable().default(null) }).strict()).max(50) }).strict();
export function parse<T>(validator: z.ZodType<T>, body: unknown): T { const result = validator.safeParse(body); if (!result.success) throw new AdminError(400, "Invalid request fields."); return result.data; }
export function validId(id: string) { if (!z.uuid().safeParse(id).success) throw new AdminError(400, "Invalid record ID."); }

type Transaction = Parameters<Parameters<ReturnType<typeof getDatabase>["transaction"]>[0]>[0];
async function log(tx: Transaction, actor: string, action: string, type: string, id: string, label?: string) {
  await tx.insert(auditLogs).values({ id: randomUUID(), actorId: actor, action, entityType: type, entityId: id, details: label ? { label } : null });
}
const invalidate = () => { revalidateTag("mysql-public-content", { expire: 0 }); revalidatePath("/", "page"); };
async function publicMedia(tx: Transaction, id: string, kind?: "image" | "video") {
  const [media] = await tx.select().from(mediaAssets).where(eq(mediaAssets.id, id)).for("update");
  if (!media || media.status !== "ready" || media.visibility !== "public" || !media.publicPath || (kind && media.kind !== kind)) throw new AdminError(409, "Choose a ready public media asset of the required type.");
}
export async function listManagedProjects() {
  return getDatabase().select().from(projects).orderBy(asc(projects.sortOrder), asc(projects.id)).limit(200);
}
export async function createProject(body: unknown, actor: string) {
  const data = parse(projectInput, body), id = randomUUID();
  await getDatabase().transaction(async tx => {
    if (data.coverMediaId) await publicMedia(tx, data.coverMediaId, "image");
    if (data.isPublished && !data.coverMediaId) throw new AdminError(409, "A published project requires a cover.");
    await tx.insert(projects).values({ id, ...data, publishedAt: data.isPublished ? nowSql() : null });
    await log(tx, actor, "project.create", "project", id, data.title);
  });
  invalidate();
  return { id };
}
export async function getManagedProject(id: string) {
  validId(id);
  const [project] = await getDatabase().select().from(projects).where(eq(projects.id, id));
  if (!project) throw new AdminError(404, "Project not found.");
  const media = await getDatabase().select().from(projectMedia).where(eq(projectMedia.projectId, id)).orderBy(asc(projectMedia.sortOrder));
  return { ...project, media };
}
export async function updateProject(id: string, body: unknown, actor: string) {
  validId(id); const { version, patch } = parseProjectUpdate(body);
  await getDatabase().transaction(async tx => {
    const [existing] = await tx.select().from(projects).where(eq(projects.id, id)).for("update");
    if (!existing) throw new AdminError(404, "Project not found.");
    if (existing.version !== version) throw new AdminError(409, "Project changed. Reload before saving.");
    const next = { ...existing, ...patch };
    if (next.coverMediaId) await publicMedia(tx, next.coverMediaId, "image");
    if (next.isPublished && !next.coverMediaId) throw new AdminError(409, "A published project requires a cover.");
    await tx.update(projects).set({ ...patch, version: version + 1, publishedAt: next.isPublished ? existing.publishedAt ?? nowSql() : null, updatedAt: nowSql() }).where(eq(projects.id, id));
    await log(tx, actor, "project.update", "project", id, next.title);
    if (next.isPublished !== existing.isPublished) await log(tx, actor, next.isPublished ? "project.publish" : "project.unpublish", "project", id, next.title);
    if (next.coverMediaId !== existing.coverMediaId) await log(tx, actor, "project.cover.replace", "project", id, next.title);
  });
  invalidate();
  return { id, version: version + 1 };
}
export async function deleteProject(id: string, body: unknown, actor: string) {
  validId(id); const { version } = parse(z.object({ version: z.int().positive() }).strict(), body);
  await getDatabase().transaction(async tx => {
    const [project] = await tx.select().from(projects).where(eq(projects.id, id)).for("update");
    if (!project) throw new AdminError(404, "Project not found.");
    if (project.version !== version) throw new AdminError(409, "Project changed. Reload before deleting.");
    await tx.delete(projects).where(eq(projects.id, id));
    await log(tx, actor, "project.delete", "project", id, project.title);
  });
  invalidate();
  return { id, deleted: true };
}
export async function replaceProjectMedia(id: string, body: unknown, actor: string) {
  validId(id); const data = parse(galleryInput, body);
  if (new Set(data.media.map(m => m.mediaAssetId)).size !== data.media.length) throw new AdminError(400, "Duplicate gallery asset.");
  await getDatabase().transaction(async tx => {
    const [project] = await tx.select().from(projects).where(eq(projects.id, id)).for("update");
    if (!project) throw new AdminError(404, "Project not found.");
    if (project.version !== data.version) throw new AdminError(409, "Project changed. Reload before saving.");
    for (const item of data.media) await publicMedia(tx, item.mediaAssetId);
    await tx.delete(projectMedia).where(eq(projectMedia.projectId, id));
    if (data.media.length) await tx.insert(projectMedia).values(data.media.map((m, sortOrder) => ({ id: randomUUID(), projectId: id, ...m, sortOrder })));
    await tx.update(projects).set({ version: data.version + 1, updatedAt: nowSql() }).where(eq(projects.id, id));
    await log(tx, actor, "project.gallery.replace", "project", id, project.title);
  });
  invalidate();
  return { id, version: data.version + 1 };
}
export async function listManagedMedia() {
  const db = getDatabase();
  const [assets, covers, gallery, slots, uploads] = await Promise.all([
    db.select().from(mediaAssets).orderBy(desc(mediaAssets.createdAt), asc(mediaAssets.id)),
    db.select({ mediaId: projects.coverMediaId, title: projects.title }).from(projects),
    db.select({ mediaId: projectMedia.mediaAssetId, title: projects.title }).from(projectMedia).innerJoin(projects, eq(projectMedia.projectId, projects.id)),
    db.select().from(siteMediaSlots),
    db.select({ entityId: auditLogs.entityId, details: auditLogs.details }).from(auditLogs).where(eq(auditLogs.action, "media.upload")).orderBy(desc(auditLogs.createdAt)),
  ]);
  return assets.map(asset => ({ ...asset, originalFilename: uploads.find(item => item.entityId === asset.id)?.details?.label ?? null, usage: [
    ...covers.filter(p => p.mediaId === asset.id).map(p => "Portfolio cover · " + p.title),
    ...gallery.filter(p => p.mediaId === asset.id).map(p => "Project gallery · " + p.title),
    ...slots.filter(slot => slot.mediaAssetId === asset.id && slot.isActive).map(slot => slot.slotKey === "booking-portrait" ? "About portrait" : getVisualSlot(slot.slotKey)?.label ?? slot.slotKey),
  ] }));
}
export async function updateMedia(id: string, body: unknown, actor: string) {
  validId(id); const data = parse(z.object({ version: z.int().positive(), altText: z.string().max(300).nullable() }).strict(), body);
  await getDatabase().transaction(async tx => {
    const [media] = await tx.select().from(mediaAssets).where(eq(mediaAssets.id, id)).for("update");
    if (!media) throw new AdminError(404, "Media not found.");
    if (media.version !== data.version) throw new AdminError(409, "Media changed. Reload before saving.");
    await tx.update(mediaAssets).set({ altText: data.altText, version: data.version + 1, updatedAt: nowSql() }).where(eq(mediaAssets.id, id));
    await log(tx, actor, "media.alt.update", "media_asset", id);
  });
  invalidate();
  return { id, version: data.version + 1 };
}
export async function listManagedSlots() { const rows = await getDatabase().select().from(siteMediaSlots).orderBy(asc(siteMediaSlots.slotKey)); return rows.some(row => row.slotKey === aiBackgroundSlot) ? rows : [...rows, { slotKey: aiBackgroundSlot, mediaAssetId: "", isActive: false, version: 0, updatedBy: null, updatedAt: "" }]; }
export async function updateSlot(key: string, body: unknown, actor: string) {
  const slot = getVisualSlot(key);
  if (!slot || slot.section === "work") throw new AdminError(400, "Use project covers for portfolio artwork; only known content slots may be edited.");
  const data = parse(z.object({ mediaAssetId: z.uuid(), version: z.int().min(0), isActive: z.boolean() }).strict(), body);
  await getDatabase().transaction(async tx => {
    const [existing] = await tx.select().from(siteMediaSlots).where(eq(siteMediaSlots.slotKey, key)).for("update");
    if (!existing && key === aiBackgroundSlot && data.version === 0) { await publicMedia(tx, data.mediaAssetId, slot.kind); await tx.insert(siteMediaSlots).values({ slotKey: key, mediaAssetId: data.mediaAssetId, isActive: data.isActive, version: 1, updatedBy: actor, updatedAt: nowSql() }); await log(tx, actor, "media.slot.update", "site_media_slot", key, slot.label); return; }
    if (!existing) throw new AdminError(404, "Media slot not found.");
    if (existing.version !== data.version) throw new AdminError(409, "Slot changed. Reload before saving.");
    await publicMedia(tx, data.mediaAssetId, slot.kind);
    await tx.update(siteMediaSlots).set({ mediaAssetId: data.mediaAssetId, isActive: data.isActive, version: data.version + 1, updatedBy: actor, updatedAt: nowSql() }).where(eq(siteMediaSlots.slotKey, key));
    await log(tx, actor, "media.slot.update", "site_media_slot", key, key === "booking-portrait" ? "About portrait" : slot.label);
  });
  invalidate();
  return { slotKey: key, version: data.version + 1 };
}
export async function listInquiries() {
  // The list deliberately omits message bodies and email credentials.
  return getDatabase().select({ id: contactInquiries.id, name: contactInquiries.name, email: contactInquiries.email, subject: contactInquiries.subject, status: contactInquiries.status, createdAt: contactInquiries.createdAt }).from(contactInquiries).orderBy(desc(contactInquiries.createdAt)).limit(100);
}
export async function getInquiry(id: string) { validId(id); const [item] = await getDatabase().select().from(contactInquiries).where(eq(contactInquiries.id, id)); if (!item) throw new AdminError(404, "Inquiry not found."); return item; }
export async function archiveInquiry(id: string, actor: string, status: "new" | "archived" = "archived") {
  validId(id);
  await getDatabase().transaction(async tx => {
    const [item] = await tx.select({ id: contactInquiries.id }).from(contactInquiries).where(eq(contactInquiries.id, id)).for("update");
    if (!item) throw new AdminError(404, "Inquiry not found.");
    await tx.update(contactInquiries).set({ status, updatedAt: nowSql() }).where(eq(contactInquiries.id, id));
    await log(tx, actor, "inquiry." + status, "contact_inquiry", id);
  });
  return { id, status };
}
export const adminActivityScope = () => or(like(auditLogs.action, "auth.%"), like(auditLogs.action, "project.%"), like(auditLogs.action, "media.%"));
export async function listAuditLogs() { return getDatabase().select().from(auditLogs).where(adminActivityScope()).orderBy(desc(auditLogs.createdAt), desc(auditLogs.id)).limit(100); }
export const ownerOnly = (role: string) => { if (role !== "owner") throw new AdminError(403, "Owner access required."); };
