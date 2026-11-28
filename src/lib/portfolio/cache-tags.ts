// Tags describe public data dependencies; signed URLs are never cached under them.
export const publicThemeTag = "public-theme";
export const publicProcessColorsTag = "public-process-colors";
export const publicEmailTag = "public-email";
export const publicVisualsTag = "public-visual-overrides";
export const publicProjectsTag = "public-projects";
export const publicCategoriesTag = "public-categories";
export const publicProjectMediaTag = "public-project-media";

export function catalogInvalidationTags(operation: FormDataEntryValue | null): string[] {
  switch (operation) {
    case "create-project": case "update-project": case "publish-project": case "unpublish-project":
      return [publicProjectsTag, publicCategoriesTag];
    case "delete-project": return [publicProjectsTag, publicCategoriesTag, publicProjectMediaTag];
    case "create-category": case "update-category": case "delete-category": return [publicCategoriesTag];
    case "assign-cover": case "remove-cover": return [publicProjectsTag];
    case "upload-image": case "upload-video": case "update-media": case "reorder-media": case "delete-media":
      return [publicProjectMediaTag];
    case "update-email": return [publicEmailTag];
    default: return [];
  }
}
