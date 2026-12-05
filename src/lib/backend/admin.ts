import "server-only";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDatabase } from "@/db";
import { adminSessions, adminUsers, auditLogs } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/db/passwords";

import type { LoginStage } from "./login-diagnostics";

export const sessionCookie = "portfolio_admin_session";
export const nowSql = () => new Date().toISOString().slice(0, 23).replace("T", " ");
export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
const csrfFor = (token: string) => tokenHash("csrf:" + token);
export class AdminError extends Error { constructor(public status: number, message: string) { super(message); } }
export const adminResponse = (data: unknown, status = 200) => NextResponse.json({ success: true, data }, { status, headers: { "Cache-Control": "no-store" } });
export function adminFailure(cause: unknown) {
  const known = cause instanceof AdminError;
  return NextResponse.json({ success: false, error: { code: known ? "REQUEST_REJECTED" : "BACKEND_UNAVAILABLE", message: known ? cause.message : "The backend is temporarily unavailable." } }, { status: known ? cause.status : 503, headers: { "Cache-Control": "no-store" } });
}
export function requireOrigin(request: Request) {
  try {
    const value = request.headers.get("origin");
    if (!value || request.headers.get("sec-fetch-site") === "cross-site") throw new Error();
    const origin = new URL(value), internal = new URL(request.url);
    // Next may normalize request.url to its internal listener hostname. Bind to
    // the browser-controlled Host header instead, never X-Forwarded-Host.
    const host = request.headers.get("host") ?? internal.host;
    const expectedHost = new URL(origin.protocol + "//" + host).host;
    if (origin.origin !== value || origin.host !== expectedHost || !["http:", "https:"].includes(origin.protocol) || (origin.protocol !== internal.protocol && origin.protocol !== "https:")) throw new Error();
  } catch { throw new AdminError(403, "Same-origin request required."); }
}
export async function readAdminJson(request: Request): Promise<unknown> {
  requireOrigin(request);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new AdminError(415, "Send JSON.");
  if (Number(request.headers.get("content-length")) > 32768) throw new AdminError(413, "Request too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new AdminError(400, "Request body required.");
  const chunks: Uint8Array[] = []; let length = 0;
  try {
    while (true) { const { done, value } = await reader.read(); if (done) break; length += value.byteLength; if (length > 32768) { await reader.cancel(); throw new AdminError(413, "Request too large."); } chunks.push(value); }
    try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw new AdminError(400, "Invalid JSON."); }
  } finally { reader.releaseLock(); }
}
export async function requireAdmin(request: Request, write = false) {
  if (write) requireOrigin(request);
  const raw = request.headers.get("cookie")?.split(";").map(c => c.trim()).find(c => c.startsWith(sessionCookie + "="))?.slice(sessionCookie.length + 1);
  if (!raw || !/^[a-f0-9]{64}$/.test(raw)) throw new AdminError(401, "Authentication required.");
  const [row] = await getDatabase().select({ session: adminSessions, user: adminUsers }).from(adminSessions).innerJoin(adminUsers, eq(adminSessions.userId, adminUsers.id))
    .where(and(eq(adminSessions.tokenHash, tokenHash(raw)), isNull(adminSessions.revokedAt), gt(adminSessions.expiresAt, nowSql()), eq(adminUsers.isActive, true))).limit(1);
  if (!row) throw new AdminError(401, "Authentication required.");
  if (write) {
    const csrf = request.headers.get("x-csrf-token") ?? "";
    if (!/^[a-f0-9]{64}$/.test(csrf) || !timingSafeEqual(Buffer.from(tokenHash(csrf), "hex"), Buffer.from(row.session.csrfHash, "hex"))) throw new AdminError(403, "Invalid CSRF token.");
  }
  return { id: row.user.id, email: row.user.email, role: row.user.role, sessionId: row.session.id, csrfToken: csrfFor(raw) };
}
async function recordFailedLogin(userId: string) {
  await getDatabase().transaction(async tx => {
    const [current] = await tx.select({
      failedLoginCount: adminUsers.failedLoginCount,
      lockedUntil: adminUsers.lockedUntil,
    }).from(adminUsers).where(eq(adminUsers.id, userId)).for("update");
    if (!current || (current.lockedUntil && current.lockedUntil > nowSql())) return;
    const failedLoginCount = Math.min(current.failedLoginCount + 1, 65535);
    await tx.update(adminUsers).set({
      failedLoginCount,
      lockedUntil: failedLoginCount >= 5 ? sql`DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 15 MINUTE)` : current.lockedUntil,
      updatedAt: nowSql(),
    }).where(eq(adminUsers.id, userId));
  });
}
const attempts = new Map<string, { until: number; count: number }>();
let globalWindow = { until: 0, count: 0 };
let dummy: Promise<string> | undefined;
export async function login(email: string, password: string, mark?: (stage: LoginStage) => void) {
  mark?.("login.rate_limit");
  const now = Date.now();
  for (const [key, item] of attempts) if (item.until < now) attempts.delete(key);
  if (globalWindow.until < now) globalWindow = { until: now + 60000, count: 0 };
  if (++globalWindow.count > 20) throw new AdminError(429, "Please try again later.");
  const key = tokenHash(email); const bucket = attempts.get(key) ?? { until: now + 900000, count: 0 };
  attempts.set(key, bucket);
  if (++bucket.count > 5) throw new AdminError(429, "Please try again later.");
  mark?.("login.database_init");
  const db = getDatabase();
  mark?.("login.user_lookup");
  const [user] = await db.select().from(adminUsers).where(eq(adminUsers.email, email)).limit(1);
  mark?.("login.password_verify");
  const encoded = user?.passwordHash ?? await (dummy ??= hashPassword(randomBytes(32).toString("hex")));
  const valid = await verifyPassword(password, encoded);
  if (!user || !user.isActive || (user.lockedUntil && user.lockedUntil > nowSql()) || !valid) {
    mark?.("login.failed_attempt");
    if (user && !valid) await recordFailedLogin(user.id);
    throw new AdminError(401, "Invalid login.");
  }
  mark?.("login.token_create");
  const token = randomBytes(32).toString("hex"), csrf = csrfFor(token);
  mark?.("login.transaction_begin");
  await getDatabase().transaction(async tx => {
    mark?.("login.account_update");
    await tx.update(adminUsers).set({ failedLoginCount: 0, lockedUntil: null, lastLoginAt: nowSql(), updatedAt: nowSql() }).where(eq(adminUsers.id, user.id));
    mark?.("login.session_insert");
    await tx.insert(adminSessions).values({ id: randomUUID(), userId: user.id, tokenHash: tokenHash(token), csrfHash: tokenHash(csrf), expiresAt: new Date(now + 8 * 3600000).toISOString().slice(0, 23).replace("T", " ") });
    mark?.("login.audit_insert");
    await tx.insert(auditLogs).values({ id: randomUUID(), actorId: user.id, action: "auth.login", entityType: "admin_session" });
    mark?.("login.transaction_finish");
  });
  return { token, csrf, user: { id: user.id, email: user.email, role: user.role } };
}
