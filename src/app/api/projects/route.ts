import { publicRead, readCategoryFilter } from "@/lib/portfolio/http";
import { createPortfolioServices } from "@/lib/portfolio/services";

export function GET(request: Request) {
  return publicRead(() => {
    const category = readCategoryFilter(request.url);
    return createPortfolioServices().projects.list(category);
  });
}
