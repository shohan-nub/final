import { z } from "zod";
import { adminFailure, adminResponse, AdminError, login, readAdminJson, sessionCookie } from "@/lib/backend/admin";
const input = z.object({ email: z.string().trim().email().max(254).transform(s => s.toLowerCase()), password: z.string().min(1).max(128) }).strict();
export async function POST(request: Request) {
  try {
    const parsed = input.safeParse(await readAdminJson(request));
    if (!parsed.success) throw new AdminError(400, "Invalid login fields.");
    const result = await login(parsed.data.email, parsed.data.password);
    const response = adminResponse({ user: result.user, csrfToken: result.csrf });
    response.cookies.set(sessionCookie, result.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 8 * 3600 });
    return response;
  } catch (e) { return adminFailure(e); }
}
