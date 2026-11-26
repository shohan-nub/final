import "server-only";

import { createClient } from "@supabase/supabase-js";
import { validatePublicConfig } from "./config";
import type { Database } from "./database";

export function getSupabasePublicConfig() {
  return validatePublicConfig(process.env.SUPABASE_URL?.trim(), process.env.SUPABASE_PUBLISHABLE_KEY?.trim());
}

function createStatelessClient(url: string, key: string) {
  return createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}

export function createPublicDataClient() {
  const { url, publishableKey } = getSupabasePublicConfig();
  return createStatelessClient(url, publishableKey);
}

export function portfolioBucket(client: ReturnType<typeof createPublicDataClient>) {
  return client.storage.from("portfolio-media");
}

export function createStorageSigner() {
  const { url } = getSupabasePublicConfig();
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!key || !/^sb_secret_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error("Invalid SUPABASE_SECRET_KEY configuration.");
  }
  return portfolioBucket(createStatelessClient(url, key));
}
