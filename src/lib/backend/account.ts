import "server-only";
import { uploadStorageStatus } from "./filesystem-storage";
import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDatabase } from "@/db";
import { adminSessions, adminUsers, auditLogs, projects, mediaAssets } from "@/db/schema";
import { count } from "drizzle-orm";
import { hashPassword, verifyPassword } from "@/db/passwords";
import { AdminError, nowSql } from "./admin";
import { parse, validId, adminActivityScope } from "./management";

export async function dashboard(role: string, userId: string) {
  const db = getDatabase();
  const [projectCounts, mediaCount, recentActivity] = await Promise.all([
    db.select({ published: projects.isPublished, count: count() }).from(projects).groupBy(projects.isPublished),
    db.select({ count: count() }).from(mediaAssets),
    db.select().from(auditLogs).where(and(adminActivityScope(), role === "owner" ? undefined : eq(auditLogs.actorId, userId))).orderBy(desc(auditLogs.createdAt)).limit(7),
  ]);
  return { projects: projectCounts.reduce((sum, p) => sum + p.count, 0), published: projectCounts.find(p => p.published)?.count ?? 0, media: mediaCount[0].count, drafts: projectCounts.find(p => !p.published)?.count ?? 0, recentActivity, uploadsEnabled: (await uploadStorageStatus()).enabled };
}
export async function listSessions(userId: string, currentId: string) {
  const rows = await getDatabase().select({ id: adminSessions.id, createdAt: adminSessions.createdAt, expiresAt: adminSessions.expiresAt, revokedAt: adminSessions.revokedAt }).from(adminSessions).where(eq(adminSessions.userId, userId)).orderBy(desc(adminSessions.createdAt)).limit(100);
  const now = nowSql();
  return rows.map(row => ({ ...row, current: row.id === currentId, active: !row.revokedAt && row.expiresAt > now }));
}
export async function revokeSession(userId: string, id: string) {
  validId(id);
  await getDatabase().transaction(async tx => {
    const [session] = await tx.select({ id: adminSessions.id }).from(adminSessions).where(and(eq(adminSessions.id, id), eq(adminSessions.userId, userId))).for("update");
    if (!session) throw new AdminError(404, "Session not found.");
    await tx.update(adminSessions).set({ revokedAt: nowSql() }).where(eq(adminSessions.id, id));
    await tx.insert(auditLogs).values({ id: randomUUID(), actorId: userId, action: "auth.session.revoke", entityType: "admin_session", entityId: id });
  });
  return { revoked: true };
}
export async function changePassword(userId: string, body: unknown) {
  const input = parse(z.object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().min(12).max(128) }).strict(), body);
  await getDatabase().transaction(async tx => {
    const [user] = await tx.select().from(adminUsers).where(eq(adminUsers.id, userId)).for("update");
    if (!user || !user.isActive || !await verifyPassword(input.currentPassword, user.passwordHash)) throw new AdminError(403, "Current password is incorrect.");
    await tx.update(adminUsers).set({ passwordHash: await hashPassword(input.newPassword), updatedAt: nowSql() }).where(eq(adminUsers.id, userId));
    await tx.update(adminSessions).set({ revokedAt: nowSql() }).where(and(eq(adminSessions.userId, userId), isNull(adminSessions.revokedAt)));
    await tx.insert(auditLogs).values({ id: randomUUID(), actorId: userId, action: "auth.password.change", entityType: "admin_user", entityId: userId });
  });
  return { changed: true, loginRequired: true };
}
