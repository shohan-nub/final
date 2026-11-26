"use server";

import { createPortfolioManagementServices } from "@/lib/portfolio/services";
import { toManagementError } from "@/lib/portfolio/services/management-errors";

export async function publishTheme(input: unknown) {
  const services = await createPortfolioManagementServices();
  if (!services) return { success: false as const, message: "Sign in to change the theme." };
  try {
    return { success: true as const, data: await services.settings.publishAppearance(input) };
  } catch (error) {
    return { success: false as const, message: toManagementError(error).message };
  }
}

export async function publishProcessColors(input: unknown) {
  const services = await createPortfolioManagementServices();
  if (!services) return { success: false as const, message: "Sign in to change process cards." };
  try {
    return { success: true as const, data: await services.settings.publishProcessColors(input) };
  } catch (error) {
    return { success: false as const, message: toManagementError(error).message };
  }
}
