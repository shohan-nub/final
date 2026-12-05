import { adminFailure, adminResponse, readAdminJson, requireAdmin } from "@/lib/backend/admin";
import { changePassword } from "@/lib/backend/account";
export async function PATCH(request: Request) { try { const user = await requireAdmin(request, true); return adminResponse(await changePassword(user.id, await readAdminJson(request))); } catch (e) { return adminFailure(e); } }
