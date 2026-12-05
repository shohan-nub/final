import { adminFailure, adminResponse, readAdminJson, requireAdmin } from "@/lib/backend/admin";
import { replaceProjectMedia } from "@/lib/backend/management";
export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) { try { const user = await requireAdmin(request, true); return adminResponse(await replaceProjectMedia((await context.params).id, await readAdminJson(request), user.id)); } catch (e) { return adminFailure(e); } }
