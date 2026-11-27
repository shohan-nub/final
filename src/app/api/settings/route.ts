import { getPublishedSettings } from "@/lib/portfolio/public-cache";
import { publicRead } from "@/lib/portfolio/http";

export function GET() {
  return publicRead(getPublishedSettings);
}
