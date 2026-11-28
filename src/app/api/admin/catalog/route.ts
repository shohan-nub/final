import { adminUnavailableMessage, isAdminAccessEnabled } from "@/lib/admin-access";
﻿import { revalidateTag } from "next/cache";
import { catalogInvalidationTags } from "@/lib/portfolio/cache-tags";
import { adminFailure, adminJson, isAdminWriteOrigin, readAdminForm } from "@/lib/portfolio/admin-http";
import { runCatalogOperation } from "@/lib/portfolio/services/catalog";
import { createPortfolioManagementServices } from "@/lib/portfolio/services";

export async function GET(request: Request) {
  if (!isAdminAccessEnabled()) return adminJson({ success: false, message: adminUnavailableMessage }, 503);
  const services = await createPortfolioManagementServices();
  if (!services) return adminJson({ success: false, message: "Sign in to manage the portfolio." }, 401);
  try {
    const projectId = new URL(request.url).searchParams.get("project");
    if (projectId !== null) return adminJson({ success: true, data: await services.media.listManaged(projectId) });
    const [projects, categories] = await Promise.all([services.projects.listManaged(), services.categories.listManaged()]);
    return adminJson({ success: true, data: { projects, categories } });
  } catch (error) {
    return adminFailure(error);
  }
}

export async function POST(request: Request) {
  if (!isAdminAccessEnabled()) return adminJson({ success: false, message: adminUnavailableMessage }, 503);
  const services = await createPortfolioManagementServices();
  if (!services) return adminJson({ success: false, message: "Sign in to manage the portfolio." }, 401);
  if (!isAdminWriteOrigin(request)) return adminJson({ success: false, message: "Invalid request origin." }, 403);
  try {
    const form = await readAdminForm(request);
    if (!form) return adminJson({ success: false, message: "The upload exceeds the size limit." }, 413);
    const data = await runCatalogOperation(services, form);
    for (const tag of catalogInvalidationTags(form.get("operation"))) revalidateTag(tag, { expire: 0 });
    return adminJson({ success: true, data });
  } catch (error) {
    return adminFailure(error);
  }
}
