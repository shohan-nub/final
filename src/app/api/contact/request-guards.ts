import "server-only";

import { createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";

export const maxInquiryBytes = 32_768;
export class InquiryRequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function readInquiryJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.split(";")[0].trim().match(/^application\/json$/i))
    throw new InquiryRequestError(415, "Send an application/json inquiry.");
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > maxInquiryBytes))
    throw new InquiryRequestError(413, "This inquiry is too large.");
  if (!request.body) throw new InquiryRequestError(400, "Please send a valid inquiry.");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxInquiryBytes) {
        await reader.cancel();
        throw new InquiryRequestError(413, "This inquiry is too large.");
      }
      chunks.push(value);
    }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
  } catch (error) {
    if (error instanceof InquiryRequestError) throw error;
    throw new InquiryRequestError(400, "Please send a valid inquiry.");
  } finally { reader.releaseLock(); }
}

export function contactRecipient(configured = process.env.CONTACT_TO_EMAIL) {
  const recipient = configured?.trim() || "heysparklab@gmail.com";
  if (!/^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(recipient) || recipient.length > 254)
    throw new InquiryRequestError(503, "Project inquiry email is not configured.");
  return recipient;
}

export function trustedContactAddress(headers: Headers, trustedHeader = process.env.CONTACT_TRUSTED_PROXY_HEADER) {
  // No forwarded header is trusted by default. Only configure a header your edge overwrites.
  if (!trustedHeader || !["x-real-ip", "cf-connecting-ip", "x-vercel-forwarded-for"].includes(trustedHeader)) return null;
  const value = headers.get(trustedHeader)?.trim();
  return value && isIP(value) ? value : null;
}

export function contactRateKeys(email: string, address: string | null, secret: string) {
  const hash = (value: string) => createHmac("sha256", secret).update(value).digest("hex");
  return { email: hash("email:" + email.trim().toLowerCase()), identity: address ? hash("ip:" + address) : null };
}

const localLimits = new Map<string, { window: number; count: number }>();
export function consumeLocalContactLimit(emailKey: string, identity: string | null, now = Date.now()) {
  const window = Math.floor(now / 60_000);
  for (const [key, entry] of localLimits) if (entry.window !== window) localLimits.delete(key);
  const limits: [string, number][] = [["global", 50], ["email:" + emailKey, 5]];
  if (identity) limits.push(["ip:" + identity, 5]);
  if (limits.some(([key, limit]) => (localLimits.get(key)?.count ?? 0) >= limit)) return false;
  for (const [key] of limits) localLimits.set(key, { window, count: (localLimits.get(key)?.count ?? 0) + 1 });
  return true;
}

// Counters and their salt are process-local. Restarts reset limits, and multiple
// instances do not share counters. No database credential is needed for delivery.
const contactLimitSecret = process.env.CONTACT_RATE_LIMIT_SECRET?.trim() || randomBytes(32).toString("hex");

export async function allowContactInquiry(request: Request, email: string) {
  const keys = contactRateKeys(email, trustedContactAddress(request.headers), contactLimitSecret);
  return consumeLocalContactLimit(keys.email, keys.identity);
}
