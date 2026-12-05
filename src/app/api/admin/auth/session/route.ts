import { adminFailure, adminResponse, requireAdmin } from "@/lib/backend/admin";
export async function GET(request: Request) {
  try { const { id, email, role, csrfToken } = await requireAdmin(request); return adminResponse({ id, email, role, csrfToken }); }
  catch (e) { return adminFailure(e); }
}
