import { publicRead, unavailableCatalog } from "@/lib/portfolio/http";
import { getPublicContent } from "@/lib/backend/catalog";

export async function GET() {
  const content = await getPublicContent();
  return content.available ? publicRead(() => content.visuals) : unavailableCatalog();
}
