import type { Metadata } from "next";
import { Playfair_Display, Space_Grotesk } from "next/font/google";
import { connection } from "next/server";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import OpeningLoader from "./components/OpeningLoader";
import PublicSiteSettings from "./components/PublicSiteSettings";
import { isVercelPreview, siteName, siteOrigin } from "./site-metadata";
import { getPublishedSettings } from "@/lib/portfolio/public-cache";
import { colorKeys, defaultThemeColors, isDarkBackground, parseThemeColors, themeVariables } from "@/lib/portfolio/theme";
import { organizationDescription } from "@/lib/site-config";
import WebMcpRegistration from "./webmcp";
import "./globals.css";

const defaultDescription = organizationDescription;
const defaultStyle = { ...Object.fromEntries(colorKeys.map(key => [themeVariables[key], defaultThemeColors[key]])),
  "--theme-on-secondary": isDarkBackground(defaultThemeColors.secondaryColor) ? "#fff" : "#000" } as CSSProperties;

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-space-grotesk",
  weight: ["400", "500", "600", "700"],
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  display: "swap",
  style: "italic",
  variable: "--font-playfair-display",
  weight: "400",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: { default: `${siteName} | Creative Technology & AI Automation Studio`, template: `%s | ${siteName}` },
  description: defaultDescription,
  applicationName: siteName,
  keywords: ["AI automation agency Bangladesh", "n8n automation", "RAG chatbot", "AI agents", "Next.js web development", "React Native app development", "Capacitor mobile apps", "custom software Bangladesh", "SparkLab"],
  authors: [{ name: siteName, url: siteOrigin }],
  creator: siteName,
  publisher: siteName,
  alternates: { canonical: siteOrigin },
  openGraph: { type: "website", siteName, locale: "en_US", url: siteOrigin, description: defaultDescription },
  twitter: { card: "summary_large_image", description: defaultDescription },
  robots: isVercelPreview ? { index: false, follow: false } : { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  // Search Console / Bing Webmaster verification tokens (TODO: set the env vars once the properties exist).
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
  icons: {
    icon: { url: "/favicon.ico", type: "image/x-icon", sizes: "16x16 32x32 48x48" },
    apple: { url: "/sparklab-mark-180.png", sizes: "180x180", type: "image/png" },
  },
  manifest: "/site.webmanifest",
};

async function PublishedTheme({ children }: { children: ReactNode }) {
  await connection();
  const settings = await getPublishedSettings();
  const colors = parseThemeColors(settings);
  if (!colors) throw new Error("Published theme settings are invalid.");
  return <PublicSiteSettings initialSettings={settings}>{children}</PublicSiteSettings>;
}

function DefaultTheme({ children }: { children: ReactNode }) {
  return <PublicSiteSettings initialSettings={null}>{children}</PublicSiteSettings>;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-og-theme="" data-dark-site-theme={isDarkBackground(defaultThemeColors.backgroundColor) ? "" : undefined} style={defaultStyle}
      className={`${spaceGrotesk.variable} ${playfairDisplay.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <OpeningLoader />
        <WebMcpRegistration />
        <Suspense fallback={<DefaultTheme>{children}</DefaultTheme>}>
          <PublishedTheme>{children}</PublishedTheme>
        </Suspense>
      </body>
    </html>
  );
}
