import { z } from "zod";
import { adminFailure, adminResponse, readAdminJson, requireAdmin } from "@/lib/backend/admin";
import { archiveInquiry, getInquiry, ownerOnly, parse } from "@/lib/backend/management";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) { try { const user = await requireAdmin(request); ownerOnly(user.role); return adminResponse(await getInquiry((await context.params).id)); } catch (e) { return adminFailure(e); } }
export async function PATCH(request: Request, context: Context) { try { const user = await requireAdmin(request, true); ownerOnly(user.role); const input = parse(z.object({ status: z.enum(["new", "archived"]) }).strict(), await readAdminJson(request)); return adminResponse(await archiveInquiry((await context.params).id, user.id, input.status)); } catch (e) { return adminFailure(e); } }
