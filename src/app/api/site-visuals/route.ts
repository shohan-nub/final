import { publicRead } from "@/lib/portfolio/http";
import { localPreviewEnabled, localPreviewRequestAllowed } from "@/lib/portfolio/local-preview";
import { LocalVisualService, PublicVisualService } from "@/lib/portfolio/services/visual-assets";

export function GET(request: Request) {
  return publicRead(() => {
    return new PublicVisualService().get().then(async published => {
      if (!localPreviewEnabled() || !localPreviewRequestAllowed(request.headers)) return published;
      const local = await new LocalVisualService().get();
      for (const [id, visual] of Object.entries(local)) {
        if (visual.customized && !published[id]?.customized) published[id] = visual;
      }
      return published;
    });
  });
}
