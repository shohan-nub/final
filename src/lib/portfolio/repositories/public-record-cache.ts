import "server-only";

import { unstable_cache } from "next/cache.js";
import { createPublicDataClient, createStorageSigner } from "@/lib/supabase/server";
import { publicCategoriesTag, publicProjectMediaTag, publicProjectsTag } from "../cache-tags";
import { CategoryRepository } from "./category";
import { MediaRepository } from "./media";
import { ProjectRepository } from "./project";

// Cache plain public rows, never clients, authentication state, or signed URLs.
const categoryList = unstable_cache(() => new CategoryRepository(createPublicDataClient()).listWithPublishedProjects(),
  ["public-category-list-v1"], { tags: [publicCategoriesTag], revalidate: false });
const categoryBySlug = unstable_cache((slug: string) => new CategoryRepository(createPublicDataClient()).findBySlug(slug),
  ["public-category-slug-v1"], { tags: [publicCategoriesTag], revalidate: false });
const projectList = unstable_cache((categoryId?: string) => new ProjectRepository(createPublicDataClient()).listPublished(categoryId),
  ["public-project-list-v1"], { tags: [publicProjectsTag, publicCategoriesTag], revalidate: false });
const projectBySlug = unstable_cache((slug: string) => new ProjectRepository(createPublicDataClient()).findPublishedBySlug(slug),
  ["public-project-slug-v1"], { tags: [publicProjectsTag, publicCategoriesTag], revalidate: false });
const projectVisuals = unstable_cache((slugs: readonly string[]) => new ProjectRepository(createPublicDataClient()).listPublishedVisuals(slugs),
  ["public-project-visuals-v1"], { tags: [publicProjectsTag], revalidate: false });
const projectMedia = unstable_cache((id: string) => new MediaRepository(createPublicDataClient(), createStorageSigner).listByProject(id),
  ["public-project-media-v1"], { tags: [publicProjectMediaTag], revalidate: false });

export class CachedPublicCategoryRepository extends CategoryRepository {
  override listWithPublishedProjects() { return categoryList(); }
  override findBySlug(slug: string) { return categoryBySlug(slug); }
}
export class CachedPublicProjectRepository extends ProjectRepository {
  override listPublished(categoryId?: string) { return projectList(categoryId); }
  override findPublishedBySlug(slug: string) { return projectBySlug(slug); }
  override listPublishedVisuals(slugs: readonly string[]) { return projectVisuals(slugs); }
}
export class CachedPublicMediaRepository extends MediaRepository {
  override listByProject(projectId: string) { return projectMedia(projectId); }
}
