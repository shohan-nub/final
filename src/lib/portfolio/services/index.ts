import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database";
import { createPublicDataClient, createStorageSigner, portfolioBucket } from "@/lib/supabase/server";
import { CategoryRepository } from "../repositories/category";
import { MediaRepository } from "../repositories/media";
import { ProjectRepository } from "../repositories/project";
import { SettingsRepository } from "../repositories/settings";
import { CategoryService } from "./category";
import { MediaService } from "./media";
import { ProjectService } from "./project";
import { SettingsService } from "./settings";

function compose(db: SupabaseClient<Database>, storage: typeof createStorageSigner) {
  const projects = new ProjectRepository(db);
  const categories = new CategoryService(new CategoryRepository(db));
  const media = new MediaService(new MediaRepository(db, storage), projects);
  return {
    projects: new ProjectService(projects, categories, media),
    categories,
    settings: new SettingsService(new SettingsRepository(db)),
    media,
  };
}

export function createPortfolioServices() {
  const { projects, categories, settings } = compose(createPublicDataClient(), createStorageSigner);
  return { projects, categories, settings };
}

export async function createPortfolioManagementServices() {
  const { getAdminSession } = await import("@/lib/supabase/session");
  const session = await getAdminSession();
  if (!session) return null;
  return compose(session.client, () => portfolioBucket(session.client));
}
