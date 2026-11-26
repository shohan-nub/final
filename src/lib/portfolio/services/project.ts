import "server-only";

import type { ManagedProjectRecord, ProjectRecord, ProjectRepository } from "../repositories/project";
import type { ManagedProject, ProjectInput } from "../management-types";
import type { Project, ProjectDetails } from "../types";
import type { CategoryService } from "./category";
import { safeHttpsUrl, ServiceError, validateSlug } from "./errors";
import type { MediaService } from "./media";
import { manage, ManagementError, requireRecord, requireUnchanged } from "./management-errors";
import { optionalText, requiredText, validateId, validateProjectUrl, validateSortOrder, validateTechnologies } from "./management-validation";

type PublishedProject = ProjectRecord & { published_at: string };

function isPublished(record: ProjectRecord | null): record is PublishedProject {
  return !!record?.published_at;
}

function toProject(record: PublishedProject, cover: Project["cover"]): Project {
  return {
    id: record.id,
    slug: record.slug,
    title: record.title,
    description: record.description,
    technologies: record.technologies,
    category: record.category,
    cover,
    liveUrl: safeHttpsUrl(record.live_url),
    githubUrl: safeHttpsUrl(record.github_url),
    sortOrder: record.sort_order,
    publishedAt: record.published_at,
  };
}

function managementSlug(slug: string) {
  return validateSlug(requiredText(slug, "Project slug", 120), "Project");
}

function toManagedProject(record: ManagedProjectRecord): ManagedProject {
  return {
    id: record.id,
    slug: record.slug,
    title: record.title,
    description: record.description,
    technologies: record.technologies,
    categoryId: record.category_id,
    coverPath: record.cover_path,
    coverAlt: record.cover_alt,
    liveUrl: record.live_url,
    githubUrl: record.github_url,
    sortOrder: record.sort_order,
    publishedAt: record.published_at,
  };
}

export class ProjectService {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly categories: CategoryService,
    private readonly media: MediaService,
  ) {}

  listManaged() {
    return manage(async () => (await this.projects.listManaged()).map(toManagedProject));
  }

  async list(categorySlug?: string): Promise<Project[]> {
    const category = categorySlug === undefined ? null : await this.categories.getBySlug(categorySlug);
    const records = (await this.projects.listPublished(category?.id)).filter(isPublished);
    const covers = await this.media.getCovers(records);
    return records.map(record => toProject(record, covers.get(record.id) ?? null));
  }

  async getPublishedVisuals(slugs: readonly string[]) {
    const records = await this.projects.listPublishedVisuals(slugs);
    return records.map(record => ({
      slug: record.slug, liveUrl: safeHttpsUrl(record.live_url),
    }));
  }

  async getBySlug(slug: string): Promise<ProjectDetails> {
    const record = await this.projects.findPublishedBySlug(validateSlug(slug, "Project"));
    if (!isPublished(record)) throw new ServiceError("NOT_FOUND", "Project not found.");
    const [covers, media] = await Promise.all([
      this.media.getCovers([record]),
      this.media.getProjectMedia(record.id),
    ]);
    return { ...toProject(record, covers.get(record.id) ?? null), media };
  }

  getById(id: string): Promise<ManagedProject> {
    return manage(async () => toManagedProject(requireRecord(
      await this.projects.findById(validateId(id, "Project")), "Project")));
  }

  isSlugAvailable(slug: string, exceptId?: string) {
    return manage(async () => !await this.projects.slugExists(managementSlug(slug),
      exceptId === undefined ? undefined : validateId(exceptId, "Project")));
  }

  create(input: ProjectInput): Promise<ManagedProject> {
    return manage(async () => {
      const slug = managementSlug(input.slug);
      const title = requiredText(input.title, "Project title", 160);
      const values = this.projectValues(input);
      const categoryId = values.category_id ?? null;
      await this.checkRelationships(slug, categoryId);
      const project = await this.projects.create({
        technologies: [], sort_order: 0, ...values, slug, title, category_id: categoryId, published_at: null,
      });
      return toManagedProject(requireRecord(project, "Project"));
    });
  }

  update(id: string, input: Partial<ProjectInput>): Promise<ManagedProject> {
    return manage(async () => {
      const projectId = validateId(id, "Project");
      const slug = input.slug === undefined ? undefined : managementSlug(input.slug);
      const title = input.title === undefined ? undefined : requiredText(input.title, "Project title", 160);
      const values = {
        ...this.projectValues(input),
        ...(slug !== undefined && { slug }),
        ...(title !== undefined && { title }),
      };
      if (!Object.keys(values).length) throw new ManagementError("INVALID_INPUT", "Provide a project field to update.");
      await this.checkRelationships(slug, values.category_id, projectId);
      return toManagedProject(requireRecord(await this.projects.update(projectId, values), "Project"));
    });
  }

  setDisplayOrder(id: string, sortOrder: number) {
    return this.update(id, { sortOrder });
  }

  assignCategory(id: string, categoryId: string | null) {
    return this.update(id, { categoryId });
  }

  publish(id: string): Promise<ManagedProject> {
    return manage(async () => {
      const projectId = validateId(id, "Project");
      const record = requireRecord(await this.projects.findById(projectId), "Project");
      if (record.published_at !== null) return toManagedProject(record);
      await this.media.requireProjectCover(projectId, record.cover_path, record.cover_alt);
      return toManagedProject(requireUnchanged(await this.projects.setPublication(
        projectId, new Date().toISOString(), record,
      )));
    });
  }

  unpublish(id: string): Promise<ManagedProject> {
    return manage(async () => {
      const projectId = validateId(id, "Project");
      const record = requireRecord(await this.projects.findById(projectId), "Project");
      if (record.published_at === null) return toManagedProject(record);
      return toManagedProject(requireUnchanged(await this.projects.setPublication(projectId, null, record)));
    });
  }

  delete(id: string) {
    return manage(async () => {
      const projectId = validateId(id, "Project");
      requireRecord(await this.projects.delete(projectId), "Project");
      return { id: projectId, cleanup: await this.media.cleanupDeletedProject(projectId) };
    });
  }

  private projectValues(input: Partial<ProjectInput>) {
    return {
      ...(input.categoryId !== undefined && {
        category_id: input.categoryId === null ? null : validateId(input.categoryId, "Category"),
      }),
      ...(input.description !== undefined && { description: optionalText(input.description, "Project description", 20_000) }),
      ...(input.technologies !== undefined && { technologies: validateTechnologies(input.technologies) }),
      ...(input.liveUrl !== undefined && { live_url: validateProjectUrl(input.liveUrl, "Live URL") }),
      ...(input.githubUrl !== undefined && { github_url: validateProjectUrl(input.githubUrl, "GitHub URL") }),
      ...(input.sortOrder !== undefined && { sort_order: validateSortOrder(input.sortOrder) }),
    };
  }

  private async checkRelationships(slug?: string, categoryId?: string | null, exceptId?: string) {
    if (slug !== undefined && await this.projects.slugExists(slug, exceptId)) {
      throw new ManagementError("DUPLICATE", "Project slug is already in use.");
    }
    if (categoryId) {
      try {
        await this.categories.getById(categoryId);
      } catch (error) {
        if (error instanceof ManagementError && error.code === "NOT_FOUND") {
          throw new ManagementError("FOREIGN_KEY_CONFLICT", "The selected category does not exist.");
        }
        throw error;
      }
    }
  }
}
