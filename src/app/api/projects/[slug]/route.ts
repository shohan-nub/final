import { publicRead } from "@/lib/portfolio/http";
import { createPortfolioServices } from "@/lib/portfolio/services";

export function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return publicRead(async () => {
    const { slug } = await params;
    return createPortfolioServices().projects.getBySlug(slug);
  });
}
