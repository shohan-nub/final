// Fail closed unless an operator explicitly enables the Admin Panel.
export function isAdminAccessEnabled(): boolean {
  return process.env.ADMIN_ACCESS_ENABLED?.trim().toLowerCase() === "true";
}

export const adminUnavailableMessage = "Admin access is temporarily unavailable.";
