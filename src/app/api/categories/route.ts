import { unavailableCatalog } from "@/lib/portfolio/http";

export function GET() {
  return unavailableCatalog();
}
