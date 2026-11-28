import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database";
import { createPublicDataClient, createStorageSigner, portfolioBucket } from "@/lib/supabase/server";
import { CategoryRepository } from "../repositories/category";
import { MediaRepository } from "../repositories/media";
import { ProjectRepository } from "../repositories/project";
import { SettingsRepository } from "../repositories/settings";
import { CachedPublicCategoryRepository, CachedPublicMediaRepository, CachedPublicProjectRepository } from "../repositories/public-record-cache";
import { CategoryService } from "./category";
import { MediaService } from "./media";
import { ProjectService } from "./project";
import { SettingsService } from "./settings";

function compose(db: SupabaseClient<Database>, storage: typeof createStorageSigner, cachePublic = false) {
  const projects = cachePublic ? new CachedPublicProjectRepository(db) : new ProjectRepository(db);
  const categories = new CategoryService(cachePublic ? new CachedPublicCategoryRepository(db) : new CategoryRepository(db));
  const media = new MediaService(cachePublic ? new CachedPublicMediaRepository(db, storage) : new MediaRepository(db, storage), projects);
  return {
    projects: new ProjectService(projects, categories, media),
    categories,
    settings: new SettingsService(new SettingsRepository(db)),
    media,
  };
}

export function createPortfolioServices() {
  const { projects, categories, settings } = compose(createPublicDataClient(), createStorageSigner, true);
  return { projects, categories, settings };
}

export async function createPortfolioManagementServices() {
  const { getAdminSession } = await import("@/lib/supabase/session");
  const session = await getAdminSession();
  if (!session) return null;
  return compose(session.client, () => portfolioBucket(session.client));
}
