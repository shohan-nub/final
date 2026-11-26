"use client";

import { useState } from "react";
import { useSharedSiteTheme } from "@/app/components/PublicSiteSettings";
import { publishTheme } from "@/app/admin/appearance/actions";
import type { WebsiteColors } from "@/lib/portfolio/management-types";
import { parseThemeColors, type ThemeDesign } from "@/lib/portfolio/theme";

export function usePublishedTheme() {
  const { theme, refresh, applySaved } = useSharedSiteTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState("");

  async function publish(input: WebsiteColors, design: ThemeDesign) {
    const colors = parseThemeColors(input);
    if (busy || !colors) return false;
    setBusy(true);
    setError("");
    setConfirmation("");
    try {
      const result = await publishTheme({ ...colors, design });
      if (!result.success) {
        setError(result.message);
        return false;
      }
      applySaved(result.data, "server", result.data.design);
      setConfirmation("Theme published.");
      return true;
    } catch {
      setError("The save could not be confirmed. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { theme, busy, error, confirmation, retry: refresh, publish };
}
