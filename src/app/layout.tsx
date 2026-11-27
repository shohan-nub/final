import type { Metadata } from "next";
import OpeningLoader from "./components/OpeningLoader";
import PublicSiteSettings from "./components/PublicSiteSettings";
import { isVercelPreview, siteOrigin } from "./site-metadata";
import { getPublishedSettings } from "@/lib/portfolio/public-cache";
import { colorKeys, defaultThemeColors, isDarkBackground, parseThemeColors, themeVariables } from "@/lib/portfolio/theme";
import type { CSSProperties } from "react";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  robots: isVercelPreview ? { index: false, follow: false } : undefined,
  icons: {
    icon: { url: "/favicon.ico", type: "image/x-icon", sizes: "16x16 32x32 48x48" },
    apple: { url: "/sparklab-mark-180.png", sizes: "180x180", type: "image/png" },
  },
  manifest: "/site.webmanifest",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const settings = await getPublishedSettings();
  const colors = parseThemeColors(settings);
  if (!colors) throw new Error("Published theme settings are invalid.");
  const style = { ...Object.fromEntries(colorKeys.map(key => [themeVariables[key], colors[key]])),
    "--theme-on-secondary": isDarkBackground(colors.secondaryColor) ? "#fff" : "#000" } as CSSProperties;
  return (
    <html lang="en" data-og-theme={settings?.design !== "modern" ? "" : undefined}
      data-custom-site-theme={colorKeys.some(key => colors[key] !== defaultThemeColors[key]) ? "" : undefined}
      data-dark-site-theme={isDarkBackground(colors.backgroundColor) ? "" : undefined} style={style}
      className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <OpeningLoader />
        <PublicSiteSettings initialSettings={settings}>{children}</PublicSiteSettings>
      </body>
    </html>
  );
}
