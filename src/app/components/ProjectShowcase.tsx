"use client";

import DeferredProjectGrid from "./DeferredProjectGrid";
import { ContourPlaceholder, FoldPlaceholder, ProjectButton, ProjectGrid } from "./ProjectGalleryLayout";
import { projects as originalProjects, type GalleryProject } from "./project-gallery-data";
import { useVisualAssets } from "./VisualAssets";
import styles from "./ProjectShowcase.module.css";

function restingPreview(project: GalleryProject) {
  if (project.effect === "prism" || project.effect === "fold") return <FoldPlaceholder project={project} />;
  if (project.effect === "contour") return <ContourPlaceholder project={project} />;
  const button = <ProjectButton project={project} />;
  return project.effect === "tilt" ? <div className={styles.tilt}>{button}</div> : button;
}

export default function ProjectShowcase() {
  const overrides = useVisualAssets();
  const projects = originalProjects.map(project => {
    const override = overrides[project.id];
    return {
      ...project, slug: project.id, originalSrc: project.src, originalAlt: project.alt,
      src: override?.url ?? project.src, alt: override?.alt ?? project.alt, href: override?.href ?? null,
    };
  });

  return (
    <section className={styles.section} id="creative-portfolio" aria-labelledby="creative-portfolio-heading">
      <div className={styles.inner}>
        <header className={styles.heading}>
          <h2 id="creative-portfolio-heading">Selected Work</h2>
          <p>Explore SparkLab&#8217;s websites, digital products, and visual identities.</p>
        </header>
        <DeferredProjectGrid projects={projects}>
          <ProjectGrid projects={projects} renderPreview={restingPreview} />
        </DeferredProjectGrid>
      </div>
    </section>
  );
}
