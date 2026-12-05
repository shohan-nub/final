import { adminFailure, adminResponse, requireAdmin } from "@/lib/backend/admin";
import { listManagedSlots } from "@/lib/backend/management";
export async function GET(request: Request) { try { await requireAdmin(request); return adminResponse(await listManagedSlots()); } catch (e) { return adminFailure(e); } }
