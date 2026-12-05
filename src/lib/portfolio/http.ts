import "server-only";

import { connection, NextResponse } from "next/server";
import type { ApiErrorCode, ApiResponse } from "./types";

const headers = { "Cache-Control": "no-store" };

export function publicFailure(code: ApiErrorCode, message: string, status: number) {
  return NextResponse.json<ApiResponse<never>>({ success: false, error: { code, message } }, { status, headers });
}

export async function publicRead<T>(read: () => T | Promise<T>) {
  await connection();
  return NextResponse.json<ApiResponse<T>>({ success: true, data: await read() }, { headers });
}

// Unknown legacy records are not fabricated or represented as a verified export.
export function unavailableCatalog() {
  return publicFailure("DATA_UNAVAILABLE", "Portfolio data is unavailable.", 503);
}
