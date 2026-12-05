// Shared metadata policy only. This module contains no server configuration.
export const mediaUploadPolicy = {
  imageBytes: 15 * 1024 * 1024,
  videoBytes: 100 * 1024 * 1024,
  maxPixels: 40_000_000,
  types: {
    "image/jpeg": ["jpg", "jpeg"], "image/png": ["png"], "image/webp": ["webp"],
    "image/gif": ["gif"], "image/avif": ["avif"], "video/mp4": ["mp4"], "video/webm": ["webm"],
  } as Record<string, string[]>,
};
export const mediaUploadAccept = Object.keys(mediaUploadPolicy.types).join(",");
export function validateUploadFile(name: string, type: string, bytes: number) {
  const extensions = mediaUploadPolicy.types[type];
  if (!extensions || !extensions.includes(name.split(".").at(-1)?.toLowerCase() ?? "")) return "Choose a JPEG, PNG, WebP, GIF, AVIF, MP4 or WebM file with a matching extension.";
  if (!Number.isSafeInteger(bytes) || bytes < 1) return "The file is empty or its size is invalid.";
  const limit = type.startsWith("image/") ? mediaUploadPolicy.imageBytes : mediaUploadPolicy.videoBytes;
  return bytes > limit ? `This ${type.startsWith("image/") ? "image exceeds 15 MB" : "video exceeds 100 MB"}.` : null;
}
export type UploadAvailability = { enabled: boolean; message: string; imageBytes: number; videoBytes: number };

import { mediaSections } from "./media-sections.mjs";
export { mediaSections } from "./media-sections.mjs";
export type MediaSection = typeof mediaSections[number];
export function uploadSection(value: string | null | undefined): MediaSection | null {
  if (value == null) return "projects";
  return mediaSections.includes(value as MediaSection) ? value as MediaSection : null;
}
