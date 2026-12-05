import { adminFailure, adminResponse, requireAdmin } from "@/lib/backend/admin";
import { listManagedMedia } from "@/lib/backend/management";
export async function GET(request: Request) { try { await requireAdmin(request); return adminResponse(await listManagedMedia()); } catch (e) { return adminFailure(e); } }
