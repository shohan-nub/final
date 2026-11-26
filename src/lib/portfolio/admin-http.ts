import "server-only";

import { mediaSizeLimit } from "./services/media-upload";
import { ManagementError, toManagementError } from "./services/management-errors";

export const adminJson = (value: unknown, status = 200) => Response.json(value, {
  status, headers: { "Cache-Control": "private, no-store" },
});

export function isAdminWriteOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!host || !origin || !URL.canParse(origin)) return false;
  const parsed = new URL(origin);
  return parsed.origin === origin && parsed.host === host && (parsed.protocol === "https:"
    || process.env.NODE_ENV === "development" && parsed.protocol === "http:"
      && ["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname));
}

export async function readAdminForm(request: Request) {
  const limit = mediaSizeLimit(true) + 64_000;
  const type = request.headers.get("content-type");
  if (!type?.startsWith("multipart/form-data;") || !request.body)
    throw new ManagementError("INVALID_INPUT", "Submit a multipart form.");
  if (Number(request.headers.get("content-length")) > limit) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  try {
    return await new Response(Buffer.concat(chunks), { headers: { "Content-Type": type } }).formData();
  } catch {
    throw new ManagementError("INVALID_INPUT", "The form could not be read.");
  }
}

export function adminFailure(error: unknown) {
  const { code, message, cleanup } = toManagementError(error);
  const status = code === "INVALID_INPUT" ? 400 : code === "NOT_FOUND" ? 404
    : ["DUPLICATE", "FOREIGN_KEY_CONFLICT", "CONFLICT"].includes(code) ? 409 : 503;
  return adminJson({ success: false, code, message, cleanup }, status);
}
