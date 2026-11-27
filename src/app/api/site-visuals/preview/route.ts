import { adminUnavailableMessage, isAdminAccessEnabled } from "@/lib/admin-access";
import { getAdminSession } from "@/lib/supabase/session";
import { localPreviewRequestAllowed } from "@/lib/portfolio/local-preview";
import { ManagementError } from "@/lib/portfolio/services/management-errors";
import { mediaSizeLimit } from "@/lib/portfolio/services/media-upload";
import { LocalVisualService } from "@/lib/portfolio/services/visual-assets";

const limit = mediaSizeLimit(true) + 64_000;
const noStore = { "Cache-Control": "no-store" };

function failure(message: string, status: number) {
  return Response.json({ success: false, message }, { status, headers: noStore });
}

async function readForm(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data;") || !request.body) {
    throw new ManagementError("INVALID_INPUT", "Submit a visual replacement form.");
  }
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
    return await new Response(Buffer.concat(chunks), { headers: { "Content-Type": request.headers.get("content-type")! } }).formData();
  } catch {
    throw new ManagementError("INVALID_INPUT", "The upload could not be read.");
  }
}

export async function POST(request: Request) {
  if (!isAdminAccessEnabled()) return failure(adminUnavailableMessage, 503);
  if (process.env.NODE_ENV !== "development" || !localPreviewRequestAllowed(request.headers, true)) {
    return failure("Local visual preview is unavailable.", 404);
  }

  if (!await getAdminSession()) return failure("Sign in to manage visuals.", 401);

  try {
    const fields = await readForm(request);
    if (!fields) return failure("The upload exceeds the preview size limit.", 413);
    const data = await new LocalVisualService().save(fields);
    return Response.json({ success: true, data }, { headers: noStore });
  } catch (error) {
    if (error instanceof ManagementError && error.code === "INVALID_INPUT") return failure(error.message, 400);
    return failure("Could not save the visual to your local preview. Try again.", 503);
  }
}
