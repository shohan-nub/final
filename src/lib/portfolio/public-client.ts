import type { ApiResponse } from "./types";

export async function readPublicApi<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, { cache: "no-store", signal });
  if (!response.ok) throw new Error("Public portfolio data is unavailable.");
  const result: ApiResponse<T> = await response.json();
  if (result.success !== true || result.data == null) {
    throw new Error("Public portfolio data is unavailable.");
  }
  return result.data;
}
