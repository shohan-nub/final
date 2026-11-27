import { NextResponse, type NextRequest } from "next/server";
import { isAdminAccessEnabled, adminUnavailableMessage } from "@/lib/admin-access";
import { createCookieClient } from "@/lib/supabase/session-client";

export async function proxy(request: NextRequest) {
  if (!isAdminAccessEnabled()) {
    return new NextResponse(adminUnavailableMessage, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
  // The login page and API routes have their own authentication checks.
  if (!request.nextUrl.pathname.startsWith("/admin/") && request.nextUrl.pathname !== "/admin") {
    return NextResponse.next({ request });
  }
  let response = NextResponse.next({ request });
  try {
    const client = createCookieClient({
      getAll: () => request.cookies.getAll(),
      setAll: (values, headers) => {
        for (const { name, value } of values) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of values) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers ?? {})) response.headers.set(name, value);
      },
    });
    const { data, error } = await client.auth.getClaims();
    if (!error && data?.claims.sub && data.claims.role === "authenticated" && data.claims.is_anonymous !== true) {
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
  } catch {
    // An unverified session never reaches an Admin page.
  }
  const login = new URL("/admin-login", request.url);
  const rejected = NextResponse.redirect(login, 303);
  for (const cookie of response.cookies.getAll()) rejected.cookies.set(cookie);
  rejected.headers.set("Cache-Control", "private, no-store");
  return rejected;
}

export const config = { matcher: ["/admin/:path*", "/admin-login", "/api/admin/:path*", "/api/site-visuals/preview"] };
