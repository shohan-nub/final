import { adminFailure, adminJson, isAdminWriteOrigin, readAdminForm } from "@/lib/portfolio/admin-http";
import { createVisualManagementService } from "@/lib/portfolio/services/visual-assets";

export async function POST(request: Request) {
  const service = await createVisualManagementService();
  if (!service) return adminJson({ success: false, message: "Sign in to manage visuals." }, 401);
  if (!isAdminWriteOrigin(request)) return adminJson({ success: false, message: "Invalid request origin." }, 403);
  try {
    const form = await readAdminForm(request);
    if (!form) return adminJson({ success: false, message: "The upload exceeds the size limit." }, 413);
    await service.save(form);
    return adminJson({ success: true });
  } catch (error) {
    return adminFailure(error);
  }
}
