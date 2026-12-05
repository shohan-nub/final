import { adminFailure, adminResponse, readAdminJson, requireAdmin } from "@/lib/backend/admin";
import { createProject, listManagedProjects } from "@/lib/backend/management";
export async function GET(request: Request) { try { await requireAdmin(request); return adminResponse(await listManagedProjects()); } catch (e) { return adminFailure(e); } }
export async function POST(request: Request) { try { const user = await requireAdmin(request, true); return adminResponse(await createProject(await readAdminJson(request), user.id), 201); } catch (e) { return adminFailure(e); } }
