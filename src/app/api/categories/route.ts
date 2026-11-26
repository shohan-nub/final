import { publicRead } from "@/lib/portfolio/http";
import { createPortfolioServices } from "@/lib/portfolio/services";

export function GET() {
  return publicRead(() => createPortfolioServices().categories.list());
}
