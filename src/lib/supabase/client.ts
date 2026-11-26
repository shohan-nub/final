"use client";

import { createBrowserClient } from "@supabase/ssr";
import { validatePublicConfig, type SupabasePublicConfig } from "./config";
import type { Database } from "./database";

// A server component can pass the public config as a prop when a browser client is needed.
export function createSupabaseBrowserClient(config: SupabasePublicConfig) {
  const { url, publishableKey } = validatePublicConfig(config.url, config.publishableKey);
  return createBrowserClient<Database>(url, publishableKey);
}
