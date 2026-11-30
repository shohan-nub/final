"use client";

import { ImageOnlyProject, ProjectGrid } from "./ProjectGalleryLayout";
import type { GalleryProject } from "./project-gallery-data";

export default function ProjectGalleryEffects({ projects }: { projects: readonly GalleryProject[] }) {
  return <ProjectGrid projects={projects} renderPreview={project => <ImageOnlyProject project={project} />} />;
}
