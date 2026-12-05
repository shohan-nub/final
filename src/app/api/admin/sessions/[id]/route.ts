import { adminFailure, adminResponse, requireAdmin } from "@/lib/backend/admin";
import { revokeSession } from "@/lib/backend/account";
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) { try { const user = await requireAdmin(request, true); return adminResponse(await revokeSession(user.id, (await context.params).id)); } catch (e) { return adminFailure(e); } }
