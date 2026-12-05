import { AdminError, adminFailure, adminResponse, requireAdmin } from "@/lib/backend/admin";
import { uploadStorageStatus } from "@/lib/backend/filesystem-storage";
import { readUpload, validateUpload, storeUpload, reserveUpload } from "@/lib/backend/media-upload";
export const maxDuration = 180;
export async function GET(request: Request) {
  try { await requireAdmin(request); return adminResponse(await uploadStorageStatus()); } catch (cause) { return adminFailure(cause); }
}
export async function POST(request: Request) {
  let release: (() => void) | undefined;
  try {
    const user = await requireAdmin(request, true);
    const status = await uploadStorageStatus();
    if (!status.enabled) throw new AdminError(503, status.message);
    release = reserveUpload(user.id);
    const input = await validateUpload(await readUpload(request));
    request.signal.throwIfAborted();
    return adminResponse(await storeUpload(input, user.id), 201);
  } catch (cause) { return adminFailure(cause); }
  finally { release?.(); }
}
