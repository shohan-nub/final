import "server-only";

import type { createPortfolioManagementServices } from "./index";
import { ManagementError } from "./management-errors";

type ManagementServices = NonNullable<Awaited<ReturnType<typeof createPortfolioManagementServices>>>;

function value(form: FormData, key: string) {
  const input = form.get(key);
  if (typeof input !== "string") throw new ManagementError("INVALID_INPUT", "Fill in the required fields.");
  return input;
}

function file(form: FormData) {
  const input = form.get("file");
  if (!input || typeof input === "string" || !input.size) throw new ManagementError("INVALID_INPUT", "Choose a file.");
  return input;
}

export function runCatalogOperation(services: ManagementServices, form: FormData) {
  const id = () => value(form, "id");
  const projectId = () => value(form, "projectId");
  const category = () => ({ name: value(form, "name"), slug: value(form, "slug") });
  const metadata = () => ({ altText: value(form, "altText"), caption: value(form, "caption") });
  const project = () => ({
    title: value(form, "title"),
    slug: value(form, "slug"),
    description: value(form, "description"),
    technologies: value(form, "technologies").split(",").map(entry => entry.trim()).filter(Boolean),
    categoryId: value(form, "categoryId") || null,
    liveUrl: value(form, "liveUrl"),
    githubUrl: value(form, "githubUrl"),
    sortOrder: Number(value(form, "sortOrder")),
  });
  switch (value(form, "operation")) {
    case "create-project": return services.projects.create(project());
    case "update-project": return services.projects.update(id(), project());
    case "publish-project": return services.projects.publish(id());
    case "unpublish-project": return services.projects.unpublish(id());
    case "delete-project": return services.projects.delete(id());
    case "create-category": return services.categories.create(category());
    case "update-category": return services.categories.update(id(), category());
    case "delete-category": return services.categories.delete(id());
    case "upload-image": return services.media.uploadImage(projectId(), { ...metadata(), file: file(form) });
    case "upload-video": return services.media.uploadVideo(projectId(), { ...metadata(), file: file(form) });
    case "assign-cover": return services.media.assignProjectCover(projectId(), file(form), value(form, "altText"));
    case "remove-cover": return services.media.removeProjectCover(projectId());
    case "update-media": return services.media.updateMediaMetadata(projectId(), id(), metadata());
    case "reorder-media": return services.media.reorderProjectMedia(projectId(), id(), Number(value(form, "sortOrder")));
    case "delete-media": return services.media.deleteMedia(projectId(), id());
    case "sign-media": return services.media.generateSignedUrl(projectId(), { mediaId: id() });
    case "sign-cover": return services.media.generateSignedUrl(projectId(), { cover: true });
    case "update-email": return services.settings.updatePublicEmail(value(form, "email"));
    default: throw new ManagementError("INVALID_INPUT", "Choose a supported operation.");
  }
}
