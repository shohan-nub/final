import { NextResponse, type NextRequest } from "next/server";
import { isAdminAccessEnabled, adminUnavailableMessage } from "@/lib/admin-access";
import { createCookieClient } from "@/lib/supabase/session-client";
import { homepageMarkdown } from "@/app/llms-content";
import { siteOrigin } from "./app/site-origin.mjs";

const homepageLink = `<${new URL("/index.md", siteOrigin).href}>; rel="alternate"; type="text/markdown", <${new URL("/llms.txt", siteOrigin).href}>; rel="describedby"; type="text/plain"`;

function acceptsMarkdown(value: string | null) {
  if (!value) return false;
  return value.split(",").some(part => {
    const [mediaType, ...parameters] = part.trim().split(";");
    if (mediaType.trim().toLowerCase() !== "text/markdown") return false;
    const quality = parameters.find(parameter => /^\s*q\s*=/i.test(parameter));
    if (!quality) return true;
    const value = Number(quality.split("=")[1]?.trim());
    return Number.isFinite(value) && value > 0 && value <= 1;
  });
}

function addVary(response: NextResponse, value: string) {
  const current = response.headers.get("Vary");
  const values = new Set((current ?? "").split(",").map(item => item.trim()).filter(Boolean));
  values.add(value);
  response.headers.set("Vary", [...values].join(", "));
}

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/") {
    if (acceptsMarkdown(request.headers.get("accept"))) {
      return new NextResponse(homepageMarkdown(), {
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Cache-Control": "private, no-store, max-age=0",
          Link: homepageLink,
          Vary: "Accept",
        },
      });
    }
    const homepageResponse = NextResponse.next({ request });
    homepageResponse.headers.set("Link", homepageLink);
    homepageResponse.headers.set("Cache-Control", "private, no-store, max-age=0");
    addVary(homepageResponse, "Accept");
    return homepageResponse;
  }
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

export const config = { matcher: ["/", "/admin/:path*", "/admin-login", "/api/admin/:path*", "/api/site-visuals/preview"] };
