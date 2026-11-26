import "server-only";

import { safeHttpsUrl } from "./errors";
import { ManagementError } from "./management-errors";

export function validateId(value: string, name: string) {
  if (typeof value !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) {
    throw new ManagementError("INVALID_INPUT", `${name} ID is invalid.`);
  }
  return value.toLowerCase();
}

export function requiredText(value: string, name: string, max: number) {
  const text = optionalText(value, name, max);
  if (text === null) throw new ManagementError("INVALID_INPUT", `${name} is required.`);
  return text;
}

export function optionalText(value: string | null, name: string, max: number) {
  if (value === null) return null;
  if (typeof value !== "string" || value.includes("\u0000")) {
    throw new ManagementError("INVALID_INPUT", `${name} must be text.`);
  }
  const text = value.trim();
  if (text.length > max) throw new ManagementError("INVALID_INPUT", `${name} is too long.`);
  return text || null;
}

export function validateSortOrder(value: number) {
  if (!Number.isInteger(value) || value < 0 || value > 2_147_483_647) {
    throw new ManagementError("INVALID_INPUT", "Display order must be a nonnegative PostgreSQL integer.");
  }
  return value;
}

export function validateProjectUrl(value: string | null, name: "Live URL" | "GitHub URL") {
  const text = optionalText(value, name, 2048);
  if (text === null) return null;
  const url = /^https:\/\//i.test(text) ? safeHttpsUrl(text) : null;
  if (!url || (name === "GitHub URL" && new URL(url).host !== "github.com")) {
    throw new ManagementError("INVALID_INPUT", `${name} is invalid.`);
  }
  return url;
}

export function validateTechnologies(values: string[]) {
  if (!Array.isArray(values) || values.length > 50) {
    throw new ManagementError("INVALID_INPUT", "Provide up to 50 technologies.");
  }
  return [...new Set(Array.from(values, value => requiredText(value, "Technology", 80)))];
}
