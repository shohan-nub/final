import { adminFailure, adminResponse, readAdminJson, requireAdmin } from "@/lib/backend/admin";
import { updateSlot } from "@/lib/backend/management";
export async function PATCH(request: Request, context: { params: Promise<{ slot: string }> }) { try { const user = await requireAdmin(request, true); return adminResponse(await updateSlot((await context.params).slot, await readAdminJson(request), user.id)); } catch (e) { return adminFailure(e); } }
