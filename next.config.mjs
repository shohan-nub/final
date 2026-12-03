// @ts-check

import { siteOrigin } from "./src/app/site-origin.mjs";

const wwwHost = `www.${new URL(siteOrigin).hostname}`;
// The old production URL. It is redirected only on production deployments, and only
// once NEXT_PUBLIC_SITE_URL points at the real domain, so the site never redirects
// to a domain that is not connected yet. Preview deployments are never redirected.
const legacyHosts = ["final-nine-ruby.vercel.app"];
const configuredSite = process.env.NEXT_PUBLIC_SITE_URL ?? "";
const redirectLegacyHosts = process.env.VERCEL_ENV === "production"
  && configuredSite.startsWith("https://") && !new URL(siteOrigin).hostname.endsWith(".vercel.app");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Same-origin framing stays allowed for the Admin live preview.
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // The hero voice prompt may ask for the microphone; nothing else needs device access.
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self), browsing-topics=()" },
];
const noindex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
const homepageLink = `<${new URL("/index.md", siteOrigin).href}>; rel="alternate"; type="text/markdown", <${new URL("/llms.txt", siteOrigin).href}>; rel="describedby"; type="text/plain"`;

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
      ...(redirectLegacyHosts ? legacyHosts.map(host => ({
        source: "/:path*",
        has: [{ type: "host", value: host.replaceAll(".", "\\.") }],
        destination: `${siteOrigin}/:path*`,
        permanent: true,
      })) : []),
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The homepage is persistently cached by Next.js and invalidated by tag.
      // An independent CDN cannot see those invalidations, so it must recheck
      // the origin instead of keeping its own stale HTML or RSC response.
      { source: "/", headers: [
        { key: "Cache-Control", value: "private, no-store, max-age=0" },
        { key: "Vary", value: "Accept" },
        { key: "Link", value: homepageLink },
      ] },
      ...["/admin", "/admin/:path*", "/admin-login", "/api/:path*"].map(source => ({ source, headers: noindex })),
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
    // inlineCss is off: it embedded every stylesheet twice (as <style> and again in the
    // RSC payload), making each HTML response ~520 KB. Measured with Lighthouse mobile,
    // separate cacheable CSS files gave the same FCP and lower TBT on every page
    // (service page Performance 76 -> 86, /services 70 -> 79, home 54 -> 56).
    inlineCss: false,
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
