import { publicFailure, publicRead, unavailableCatalog } from "@/lib/portfolio/http";
import { getPublicContent } from "@/lib/backend/catalog";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if ([...searchParams.keys()].length) {
    return publicFailure("INVALID_INPUT", "This portfolio does not accept category filters or query parameters.", 400);
  }
  const content = await getPublicContent();
  return content.available ? publicRead(() => content.projects) : unavailableCatalog();
}
