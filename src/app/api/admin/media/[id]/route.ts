import { adminFailure, adminResponse, readAdminJson, requireAdmin } from "@/lib/backend/admin";
import { updateMedia } from "@/lib/backend/management";
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) { try { const user = await requireAdmin(request, true); return adminResponse(await updateMedia((await context.params).id, await readAdminJson(request), user.id)); } catch (e) { return adminFailure(e); } }
