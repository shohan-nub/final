import "server-only";
import { randomUUID, createHash } from "node:crypto";
import { and, desc, eq, gte } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { getDatabase, getPool } from "@/db";
import { contactInquiries } from "@/db/schema";

export async function saveInquiry(input: Pick<typeof contactInquiries.$inferInsert, "kind" | "name" | "email" | "company" | "subject" | "serviceKey" | "serviceLabel" | "budgetKey" | "budgetLabel" | "timeline" | "websiteUrl" | "message">) {
  const requestHash = createHash("sha256").update(JSON.stringify({ ...input, email: input.email.toLowerCase() })).digest("hex");
  const connection = await getPool().getConnection();
  const lock = "inquiry_" + requestHash.slice(0, 56);
  let acquired = false;
  try {
    const [rows] = await connection.execute("SELECT GET_LOCK(?, 5) AS acquired", [lock]);
    acquired = Number((rows as { acquired: number }[])[0].acquired) === 1;
    if (!acquired) throw new Error("Inquiry lock unavailable.");
    const db = drizzle({ client: connection });
    const since = new Date(Date.now() - 15 * 60_000).toISOString().slice(0, 23).replace("T", " ");
    const [previous] = await db.select({ id: contactInquiries.id, sentAt: contactInquiries.sentAt }).from(contactInquiries).where(and(eq(contactInquiries.requestHash, requestHash), gte(contactInquiries.createdAt, since))).orderBy(desc(contactInquiries.createdAt)).limit(1);
    if (previous) return { id: previous.id, duplicate: true, delivered: Boolean(previous.sentAt) };
    const id = randomUUID();
    await db.insert(contactInquiries).values({ id, ...input, requestHash, attemptCount: 1 });
    return { id, duplicate: false, delivered: false };
  } finally {
    if (acquired) await connection.execute("SELECT RELEASE_LOCK(?)", [lock]).catch(() => { connection.destroy(); });
    connection.release();
  }
}

export async function markInquiryDelivery(id: string, outcome: "sent" | "unconfigured" | "failed") {
  const now = new Date().toISOString().slice(0, 23).replace("T", " ");
  await getDatabase().update(contactInquiries).set({ status: outcome === "sent" ? "emailed" : "delivery_failed", sentAt: outcome === "sent" ? now : null, lastErrorCode: outcome === "sent" ? null : outcome === "unconfigured" ? "MAIL_UNCONFIGURED" : "MAIL_DELIVERY_FAILED", updatedAt: now }).where(eq(contactInquiries.id, id));
}
