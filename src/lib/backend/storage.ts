import "server-only";
import { uploadsVerified } from "./filesystem-storage";
import { mediaKeyParts, filesystemPublicUrl } from "./filesystem-core";

export interface PublicMediaStorage {
  publicUrl(path: string | null): string | null;
  readonly uploadsEnabled: boolean;
}
export const mediaStorage: PublicMediaStorage = {
  get uploadsEnabled() { return uploadsVerified(); },
  publicUrl(value) {
    if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\r\n]/.test(value)) return null;
    if (value.startsWith("/media/uploads/")) {
      const parts = value.slice("/media/uploads/".length).split("/");
      const key = "portfolio-media/" + parts.join("/");
      return parts.length === 2 && mediaKeyParts(key) && filesystemPublicUrl(key) === value ? value : null;
    }
    return value;
  },
};
