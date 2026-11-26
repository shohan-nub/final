import "server-only";

import { RepositoryError, StorageRepositoryError } from "../repositories/result";
import type { StorageCleanup } from "../management-types";
import { ServiceError } from "./errors";

export type ManagementErrorCode = "INVALID_INPUT" | "DUPLICATE" | "NOT_FOUND" | "FOREIGN_KEY_CONFLICT"
  | "CONFLICT" | "STORAGE_FAILURE" | "DATABASE_FAILURE";

export class ManagementError extends Error {
  constructor(
    readonly code: ManagementErrorCode,
    message: string,
    readonly cleanup?: StorageCleanup,
  ) {
    super(message);
    this.name = "ManagementError";
  }
}

export function toManagementError(error: unknown): ManagementError {
  if (error instanceof ManagementError) return error;
  if (error instanceof ServiceError && (error.code === "INVALID_INPUT" || error.code === "NOT_FOUND")) {
    return new ManagementError("INVALID_INPUT", error.message);
  }
  if (error instanceof StorageRepositoryError) {
    return new ManagementError("STORAGE_FAILURE", "Could not complete the Storage operation.");
  }
  if (error instanceof RepositoryError) {
    if (error.code === "40001") return new ManagementError("CONFLICT", "This record changed. Reload and try again.");
    if (error.code === "23505") return new ManagementError("DUPLICATE", "A record with those values already exists.");
    if (error.code === "23503") return new ManagementError("FOREIGN_KEY_CONFLICT", "The operation conflicts with a related record.");
    if (error.code === "23502" || error.code === "23514" || error.code === "22P02") {
      return new ManagementError("INVALID_INPUT", "The data does not satisfy the database constraints.");
    }
  }
  return new ManagementError("DATABASE_FAILURE", "Could not complete the database operation.");
}

export async function manage<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw toManagementError(error);
  }
}

export function requireRecord<T>(record: T | null, name: string): T {
  if (record === null) throw new ManagementError("NOT_FOUND", `${name} not found.`);
  return record;
}

export function requireUnchanged<T>(record: T | null): T {
  if (record === null) throw new ManagementError("CONFLICT", "The project changed. Reload it and try again.");
  return record;
}
