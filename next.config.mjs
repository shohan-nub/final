// @ts-check

import { siteOrigin } from "./src/app/site-origin.mjs";

const wwwHost = `www.${new URL(siteOrigin).hostname}`;

/** @type {import("next").NextConfig} */
const nextConfig = {
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: wwwHost.replaceAll(".", "\\.") }],
        destination: `${siteOrigin}/:path*`,
        permanent: true,
      },
    ];
  },
  images: {
    // A 650px candidate matches common 360px / 2x service-image layouts.
    deviceSizes: [640, 650, 750, 828, 1080, 1200, 1920, 2048, 3840],
    localPatterns: [
      { pathname: "/**", search: "" },
      // Only this local asset folder needs content-version query strings.
      { pathname: "/seo-geo-showcase/*.webp" },
    ],
  },
  experimental: {
    agentFeedback: true,
    // Inline the (small, ~35 KB) global CSS so first paint does not wait on
    // separate render-blocking stylesheet requests.
    inlineCss: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: {
    rules: {
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
