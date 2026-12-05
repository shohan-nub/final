import { adminFailure, adminResponse, requireAdmin } from "@/lib/backend/admin";
import { listSessions } from "@/lib/backend/account";
export async function GET(request: Request) { try { const user = await requireAdmin(request); return adminResponse(await listSessions(user.id, user.sessionId)); } catch (e) { return adminFailure(e); } }
