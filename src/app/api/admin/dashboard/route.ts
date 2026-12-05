import { adminFailure, adminResponse, requireAdmin } from "@/lib/backend/admin";
import { dashboard } from "@/lib/backend/account";
export async function GET(request: Request) { try { const user = await requireAdmin(request); return adminResponse(await dashboard(user.role, user.id)); } catch (e) { return adminFailure(e); } }
