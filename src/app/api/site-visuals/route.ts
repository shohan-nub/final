import { publicRead } from "@/lib/portfolio/http";
import { isAdminAccessEnabled } from "@/lib/admin-access";
import { localPreviewEnabled, localPreviewRequestAllowed } from "@/lib/portfolio/local-preview";
import { LocalVisualService, PublicVisualService } from "@/lib/portfolio/services/visual-assets";

// Only a verified Admin session receives the editing fields (saved alt text, Storage originals).
// Visitors get the generic, name-free version (client work is confidential).
async function isAdminRequest(request: Request) {
  if (!isAdminAccessEnabled() || !/(?:^|;\s*)sb-[^=]*auth-token/.test(request.headers.get("cookie") ?? "")) return false;
  const { getAdminSession } = await import("@/lib/supabase/session");
  return !!await getAdminSession();
}

export function GET(request: Request) {
  return publicRead(async () => {
    const admin = await isAdminRequest(request);
    const published = await new PublicVisualService().get({ admin });
    if (!localPreviewEnabled() || !localPreviewRequestAllowed(request.headers)) return published;
    const local = await new LocalVisualService().get();
    for (const [id, visual] of Object.entries(local)) {
      if (visual.customized && !published[id]?.customized) published[id] = visual;
    }
    return published;
  });
}
