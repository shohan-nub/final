import { storageDiagnostics } from "@/lib/backend/storage-diagnostics";

export async function GET(request: Request) { return storageDiagnostics(request, false); }
export async function POST(request: Request) { return storageDiagnostics(request, true); }
