import { publicRead } from "@/lib/portfolio/http";
import { createPortfolioServices } from "@/lib/portfolio/services";
import { ServiceError } from "@/lib/portfolio/services/errors";
import { createLocalThemeService, localThemeReadEnabled, localThemeRequestAllowed } from "@/lib/portfolio/services/local-theme";

export function GET(request: Request) {
  return publicRead(async () => {
    if (process.env.NODE_ENV === "development" && localThemeReadEnabled()) {
      if (!localThemeRequestAllowed(request.headers)) {
        throw new ServiceError("DATA_UNAVAILABLE", "Local theme preview is available on loopback.");
      }
      const published = await createPortfolioServices().settings.getPublicAppearance().catch(() => null);
      if (published && "design" in published) return published;
      return createLocalThemeService().get();
    }
    return createPortfolioServices().settings.getPublicAppearance();
  });
}
