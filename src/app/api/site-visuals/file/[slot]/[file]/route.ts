import { localPreviewRequestAllowed } from "@/lib/portfolio/local-preview";
import { LocalVisualService, PublicVisualService } from "@/lib/portfolio/services/visual-assets";
import { visualFileName } from "@/lib/portfolio/repositories/visual-assets";

const contentTypes: Record<string, string> = {
  webp: "image/webp", jpg: "image/jpeg", png: "image/png", mp4: "video/mp4",
};
const noStore = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

function byteRange(header: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const first = Number(match[1]);
  const last = Number(match[2]);
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last)) return null;
  const start = match[1] ? first : Math.max(0, size - last);
  const end = !match[1] || !match[2] ? size - 1 : Math.min(last, size - 1);
  return start <= end ? { start, end } : null;
}

export async function GET(request: Request, { params }: RouteContext<"/api/site-visuals/file/[slot]/[file]">) {
  const { slot, file } = await params;
  if (process.env.NODE_ENV !== "development" || !localPreviewRequestAllowed(request.headers)) {
    // Published work covers are served from here, so visitors never see their Storage path.
    if (file !== "original" && !visualFileName.test(file)) return new Response(null, { status: 404, headers: noStore });
    const cover = await new PublicVisualService().coverFile(slot, file).catch(() => null);
    if (!cover) return new Response(null, { status: 404, headers: noStore });
    return new Response(cover.body, { headers: {
      "Content-Type": cover.headers.get("content-type") ?? "application/octet-stream",
      "Cache-Control": "public, max-age=300, s-maxage=300", "X-Content-Type-Options": "nosniff",
    } });
  }
  const contentType = contentTypes[file.split(".").at(-1) ?? ""];
  const object = contentType ? await new LocalVisualService().file(slot, file).catch(() => null) : null;
  if (!object || !contentType) return new Response(null, { status: 404, headers: noStore });

  const requested = request.headers.get("range");
  const range = requested ? byteRange(requested, object.size) : { start: 0, end: object.size - 1 };
  const headers = new Headers({ ...noStore, "Content-Type": contentType, "Accept-Ranges": "bytes" });
  if (!range) {
    headers.set("Content-Range", `bytes */${object.size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set("Content-Length", String(range.end - range.start + 1));
  if (requested) headers.set("Content-Range", `bytes ${range.start}-${range.end}/${object.size}`);
  try {
    return new Response(await object.read(range), { status: requested ? 206 : 200, headers });
  } catch {
    return new Response(null, { status: 503, headers: noStore });
  }
}
