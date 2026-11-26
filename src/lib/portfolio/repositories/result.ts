import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";

export class RepositoryError extends Error {
  constructor(readonly operation: string, readonly code?: string) {
    super("Portfolio data access failed.");
  }
}

export class StorageRepositoryError extends Error {
  constructor(readonly operation: string) {
    super("Portfolio Storage operation failed.");
  }
}

export function readResult<T>(
  operation: string,
  result: { data: T | null; error: PostgrestError | null },
) {
  if (result.error) throw new RepositoryError(operation, result.error.code);
  return result.data;
}
