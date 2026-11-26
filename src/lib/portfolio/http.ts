import "server-only";

import { connection, NextResponse } from "next/server";
import { resolveServiceError, ServiceError } from "./services/errors";
import type { ApiErrorCode, ApiResponse } from "./types";

const headers = { "Cache-Control": "no-store" };
const errorStatuses: Record<ApiErrorCode, number> = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  DATA_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
};

function failure(code: ApiErrorCode, message: string, status: number) {
  return NextResponse.json<ApiResponse<never>>({ success: false, error: { code, message } }, { status, headers });
}

export async function publicRead<T>(read: () => Promise<T>) {
  await connection();
  try {
    return NextResponse.json<ApiResponse<T>>({ success: true, data: await read() }, { headers });
  } catch (error) {
    const { code, message } = resolveServiceError(error);
    return failure(code, message, errorStatuses[code]);
  }
}

export function readCategoryFilter(url: string) {
  const { searchParams } = new URL(url);
  const categories = searchParams.getAll("category");
  if (categories.length > 1 || [...searchParams.keys()].some(key => key !== "category")) {
    throw new ServiceError("INVALID_INPUT", "Use at most one category query parameter.");
  }
  return categories[0];
}
