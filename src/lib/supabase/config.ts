export type SupabasePublicConfig = { url: string; publishableKey: string };

export function validatePublicConfig(url?: string, publishableKey?: string): SupabasePublicConfig {
  const projectUrl = url && URL.canParse(url) ? new URL(url) : null;
  if (!projectUrl || projectUrl.protocol !== "https:" || projectUrl.username || projectUrl.password
      || projectUrl.pathname !== "/" || projectUrl.search || projectUrl.hash) {
    throw new Error("Invalid SUPABASE_URL configuration.");
  }
  if (!publishableKey || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
    throw new Error("Invalid SUPABASE_PUBLISHABLE_KEY configuration.");
  }
  return { url: projectUrl.origin, publishableKey };
}
