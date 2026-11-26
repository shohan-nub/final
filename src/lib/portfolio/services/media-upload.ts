import "server-only";

import { randomUUID } from "node:crypto";
import { ManagementError } from "./management-errors";

export type MediaFolder = "cover" | "gallery" | "demo";

const formats = {
  "image/webp": { extension: "webp", offset: 8, signature: [87, 69, 66, 80], header: [82, 73, 70, 70] },
  "image/jpeg": { extension: "jpg", offset: 0, signature: [255, 216, 255], header: [] },
  "image/png": { extension: "png", offset: 0, signature: [137, 80, 78, 71, 13, 10, 26, 10], header: [] },
  "video/mp4": { extension: "mp4", offset: 4, signature: [102, 116, 121, 112], header: [] },
} as const;

export const mediaSizeLimit = (isVideo: boolean) => isVideo ? 40_000_000 : 2_000_000;

export async function mediaExtension(file: Blob, isVideo: boolean) {
  if (!(file instanceof Blob)) throw new ManagementError("INVALID_INPUT", "Provide a media file.");
  const maxSize = mediaSizeLimit(isVideo);
  if (!file.size || file.size > maxSize) {
    throw new ManagementError("INVALID_INPUT", `File size must be greater than zero and at most ${maxSize} bytes.`);
  }
  if (!Object.hasOwn(formats, file.type) || isVideo !== (file.type === "video/mp4")) {
    throw new ManagementError("INVALID_INPUT", isVideo ? "Only MP4 videos are supported." : "Use WebP, JPEG, or PNG images.");
  }
  const { extension, offset, signature, header } = formats[file.type as keyof typeof formats];
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (!header.every((value, index) => bytes[index] === value)
      || !signature.every((value, index) => bytes[offset + index] === value)
      || (isVideo && bytes.length < 12)) {
    throw new ManagementError("INVALID_INPUT", "The file content does not match its media type.");
  }
  return extension;
}

export async function uploadPath(projectId: string, folder: MediaFolder, file: Blob) {
  return `projects/${projectId}/${folder}/${randomUUID()}.${await mediaExtension(file, folder === "demo")}`;
}
