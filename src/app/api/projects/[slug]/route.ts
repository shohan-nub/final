import { publicFailure, publicRead, unavailableCatalog } from "@/lib/portfolio/http";
import { readPublicProject } from "@/lib/backend/catalog";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return publicFailure("INVALID_INPUT", "Project slug is invalid.", 400);
  }
  try {
    const project = await readPublicProject(slug);
    return project ? publicRead(() => project) : publicFailure("NOT_FOUND", "Project not found.", 404);
  } catch { return unavailableCatalog(); }
}
