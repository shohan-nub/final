"use server";

import { updateTag } from "next/cache";
import { adminUnavailableMessage, isAdminAccessEnabled } from "@/lib/admin-access";
import { publicThemeTag, publicProcessColorsTag } from "@/lib/portfolio/public-cache";
import { createPortfolioManagementServices } from "@/lib/portfolio/services";
import { toManagementError } from "@/lib/portfolio/services/management-errors";

export async function publishTheme(input: unknown) {
  if (!isAdminAccessEnabled()) return { success: false as const, message: adminUnavailableMessage };
  const services = await createPortfolioManagementServices();
  if (!services) return { success: false as const, message: "Sign in to change the theme." };
  try {
    const data = await services.settings.publishAppearance(input);
    updateTag(publicThemeTag);
    return { success: true as const, data };
  } catch (error) {
    return { success: false as const, message: toManagementError(error).message };
  }
}

export async function publishProcessColors(input: unknown) {
  if (!isAdminAccessEnabled()) return { success: false as const, message: adminUnavailableMessage };
  const services = await createPortfolioManagementServices();
  if (!services) return { success: false as const, message: "Sign in to change process cards." };
  try {
    const data = await services.settings.publishProcessColors(input);
    updateTag(publicProcessColorsTag);
    return { success: true as const, data };
  } catch (error) {
    return { success: false as const, message: toManagementError(error).message };
  }
}
