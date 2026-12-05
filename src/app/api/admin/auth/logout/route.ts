import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDatabase } from "@/db";
import { adminSessions, auditLogs } from "@/db/schema";
import { adminFailure, adminResponse, nowSql, requireAdmin, sessionCookie } from "@/lib/backend/admin";
export async function POST(request: Request) {
  try {
    const user = await requireAdmin(request, true);
    await getDatabase().transaction(async tx => {
      await tx.update(adminSessions).set({ revokedAt: nowSql() }).where(eq(adminSessions.id, user.sessionId));
      await tx.insert(auditLogs).values({ id: randomUUID(), actorId: user.id, action: "auth.logout", entityType: "admin_session", entityId: user.sessionId });
    });
    const response = adminResponse({ loggedOut: true });
    response.cookies.set(sessionCookie, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 0 });
    return response;
  } catch (e) { return adminFailure(e); }
}
