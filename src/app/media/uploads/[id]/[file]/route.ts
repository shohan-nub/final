import { serveUploadedMedia } from "@/lib/backend/media-serving";

type Context = { params: Promise<{ id: string; file: string }> };
export async function GET(request: Request, context: Context) {
  const { id, file } = await context.params;
  return serveUploadedMedia(request, id, file);
}
export async function HEAD(request: Request, context: Context) {
  const { id, file } = await context.params;
  return serveUploadedMedia(request, id, file);
}
