import "server-only";
import { checkFilesystem, filesystemAdapter, filesystemConfiguration } from "./filesystem-core";
import { mediaUploadPolicy, type UploadAvailability } from "@/lib/media-upload-policy";

let cached: { key: string; expires: number; status: UploadAvailability } | undefined;
export async function uploadStorageStatus(): Promise<UploadAvailability> {
  const config = filesystemConfiguration(), key = JSON.stringify(config);
  if (cached?.key === key && cached.expires > Date.now()) return cached.status;
  let enabled = false, message = "Uploads are disabled until a verified persistent filesystem directory is configured.";
  if (config) {
    try {
      const result = await checkFilesystem(config, true); enabled = result.ready;
      message = enabled ? "Filesystem storage ready. Upload images up to 15 MB or MP4/WebM videos up to 100 MB." : "Production uploads are disabled until filesystem persistence is verified across an application restart and redeployment.";
    } catch { message = "Filesystem access or persistence verification failed. Uploads remain disabled."; }
  }
  const status = { enabled, message, imageBytes: mediaUploadPolicy.imageBytes, videoBytes: mediaUploadPolicy.videoBytes };
  cached = { key, status, expires: Date.now() + (enabled ? 60_000 : 10_000) };
  return status;
}
export function uploadsVerified() { return Boolean(cached?.key === JSON.stringify(filesystemConfiguration()) && cached.status.enabled && cached.expires > Date.now()); }
export async function uploadStorage() {
  const config = filesystemConfiguration();
  if (!config || !(await uploadStorageStatus()).enabled) throw Error("FILESYSTEM_NOT_READY");
  return filesystemAdapter(config);
}
