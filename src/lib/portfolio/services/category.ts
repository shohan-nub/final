import "server-only";

import type { CategoryRepository } from "../repositories/category";
import type { ProjectCategory } from "../types";
import type { CategoryInput } from "../management-types";
import { ServiceError, validateSlug } from "./errors";
import { manage, ManagementError, requireRecord } from "./management-errors";
import { requiredText, validateId } from "./management-validation";

function categorySlug(slug: string) {
  return validateSlug(requiredText(slug, "Category slug", 120), "Category");
}

function categoryName(name: string) {
  return requiredText(name, "Category name", 120);
}

export class CategoryService {
  constructor(private readonly categories: CategoryRepository) {}

  listManaged() {
    return manage(async () => (await this.categories.listManaged()));
  }

  async list(): Promise<ProjectCategory[]> {
    const categories = await this.categories.listWithPublishedProjects();
    return categories.map(({ id, slug, name }) => ({ id, slug, name }));
  }

  async getBySlug(slug: string): Promise<ProjectCategory> {
    const category = await this.categories.findBySlug(validateSlug(slug, "Category"));
    if (!category) throw new ServiceError("NOT_FOUND", "Category not found.");
    const { id, name } = category;
    return { id, slug: category.slug, name };
  }

  getById(id: string): Promise<ProjectCategory> {
    return manage(async () => requireRecord(await this.categories.findById(validateId(id, "Category")), "Category"));
  }

  isSlugAvailable(slug: string, exceptId?: string) {
    return manage(async () => !await this.categories.slugExists(categorySlug(slug),
      exceptId === undefined ? undefined : validateId(exceptId, "Category")));
  }

  isNameAvailable(name: string, exceptId?: string) {
    return manage(async () => !await this.categories.nameExists(categoryName(name),
      exceptId === undefined ? undefined : validateId(exceptId, "Category")));
  }

  create(input: CategoryInput): Promise<ProjectCategory> {
    return manage(async () => {
      const slug = categorySlug(input.slug);
      const name = categoryName(input.name);
      await this.ensureAvailable({ slug, name });
      return requireRecord(await this.categories.create({ slug, name }), "Category");
    });
  }

  update(id: string, input: Partial<CategoryInput>): Promise<ProjectCategory> {
    return manage(async () => {
      const categoryId = validateId(id, "Category");
      const values = {
        ...(input.slug !== undefined && { slug: categorySlug(input.slug) }),
        ...(input.name !== undefined && { name: categoryName(input.name) }),
      };
      if (!Object.keys(values).length) throw new ManagementError("INVALID_INPUT", "Provide a category field to update.");
      await this.ensureAvailable(values, categoryId);
      return requireRecord(await this.categories.update(categoryId, values), "Category");
    });
  }

  delete(id: string) {
    return manage(async () => {
      const categoryId = validateId(id, "Category");
      if (await this.categories.hasProjects(categoryId)) {
        throw new ManagementError("FOREIGN_KEY_CONFLICT", "Reassign the category’s projects before deleting it.");
      }
      return requireRecord(await this.categories.delete(categoryId), "Category");
    });
  }

  private async ensureAvailable(values: Partial<CategoryInput>, exceptId?: string) {
    const [slugExists, nameExists] = await Promise.all([
      values.slug && this.categories.slugExists(values.slug, exceptId),
      values.name && this.categories.nameExists(values.name, exceptId),
    ]);
    if (slugExists) throw new ManagementError("DUPLICATE", "Category slug is already in use.");
    if (nameExists) throw new ManagementError("DUPLICATE", "Category name is already in use.");
  }
}
