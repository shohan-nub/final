import { adminFailure, adminResponse, requireAdmin } from "@/lib/backend/admin";
import { listInquiries, ownerOnly } from "@/lib/backend/management";
export async function GET(request: Request) { try { const user = await requireAdmin(request); ownerOnly(user.role); return adminResponse(await listInquiries()); } catch (e) { return adminFailure(e); } }
