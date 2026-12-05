import { adminFailure, adminResponse, readAdminJson, requireAdmin } from "@/lib/backend/admin";
import { getManagedProject, updateProject, deleteProject } from "@/lib/backend/management";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) { try { await requireAdmin(request); return adminResponse(await getManagedProject((await context.params).id)); } catch (e) { return adminFailure(e); } }
export async function PATCH(request: Request, context: Context) { try { const user = await requireAdmin(request, true); return adminResponse(await updateProject((await context.params).id, await readAdminJson(request), user.id)); } catch (e) { return adminFailure(e); } }
export async function DELETE(request: Request, context: Context) { try { const user = await requireAdmin(request, true); return adminResponse(await deleteProject((await context.params).id, await readAdminJson(request), user.id)); } catch (e) { return adminFailure(e); } }
