import { NextResponse, type NextRequest } from "next/server";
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
  return NextResponse.next({ request });
}

export const config = { matcher: ["/"] };
