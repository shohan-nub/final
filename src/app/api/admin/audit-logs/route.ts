import { adminFailure, adminResponse, requireAdmin } from "@/lib/backend/admin";
import { listAuditLogs, ownerOnly } from "@/lib/backend/management";
export async function GET(request: Request) { try { const user = await requireAdmin(request); ownerOnly(user.role); return adminResponse(await listAuditLogs()); } catch (e) { return adminFailure(e); } }
