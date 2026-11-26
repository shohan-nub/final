import "server-only";

import { RepositoryError } from "../repositories/result";
import type { ApiErrorCode } from "../types";

export class ServiceError extends Error {
  constructor(readonly code: ApiErrorCode, message: string) {
    super(message);
  }
}

export function resolveServiceError(error: unknown): ServiceError {
  if (error instanceof ServiceError) return error;
  if (error instanceof RepositoryError) {
    console.error("Portfolio repository error", { operation: error.operation, code: error.code });
    return new ServiceError("DATA_UNAVAILABLE", "Portfolio data is temporarily unavailable.");
  }
  console.error("Unexpected portfolio API error.");
  return new ServiceError("INTERNAL_ERROR", "Unable to complete the request.");
}

export function validateSlug(slug: string, field: "Project" | "Category") {
  if (slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new ServiceError("INVALID_INPUT", `${field} slug is invalid.`);
  }
  return slug;
}

export function safeHttpsUrl(value: string | null) {
  if (!value || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
}
