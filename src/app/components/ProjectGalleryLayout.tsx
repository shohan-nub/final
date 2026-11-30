import { useState, type ComponentProps, type ReactNode } from "react";
import Image from "next/image";
import type { GalleryProject } from "./project-gallery-data";
import styles from "./ProjectShowcase.module.css";

export const tileSizes = "(max-width: 600px) 46vw, (max-width: 980px) 31vw, (max-width: 1320px) 23vw, 298px";
const wideSizes = "(max-width: 600px) 46vw, (max-width: 980px) 63vw, (max-width: 1320px) 47vw, 612px";
export const detailSizes = "(max-width: 600px) 85vw, (max-width: 980px) 58vw, (max-width: 1320px) 43vw, 552px";
const depthSizes = "(max-width: 600px) 48vw, (max-width: 980px) 32vw, (max-width: 1320px) 51vw, 662px";

export function Artwork({ project, decorative = false }: { project: GalleryProject; decorative?: boolean }) {
  const { slug } = project;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [failedOriginal, setFailedOriginal] = useState(false);
  const fallback = project.src === failedSrc;
  const src = fallback ? project.originalSrc : project.src;
  if (src === project.originalSrc && failedOriginal) {
    return decorative ? null : <span className={styles.artUnavailable}>Image unavailable</span>;
  }
  return (
    <Image
      src={src}
      alt={decorative ? "" : fallback ? project.originalAlt : project.alt}
      fill
      unoptimized={src !== project.originalSrc}
      sizes={slug === "work-01" ? wideSizes : slug === "work-02" ? depthSizes : tileSizes}
      draggable={false}
      className={styles.art}
      onError={() => {
        if (src === project.originalSrc) setFailedOriginal(true);
        else setFailedSrc(src);
      }}
    />
  );
}

export function FoldPlaceholder({ project }: { project: GalleryProject }) {
  const prism = project.effect === "prism";
  return <div>
    <div className={styles.foldArtwork} style={{ aspectRatio: prism ? 1.76 : 1.62, borderRadius: prism ? 15 : 16 }}>
      <Artwork project={project} />
      {!prism && <span className={styles.indicator} aria-hidden="true">+</span>}
    </div>
    {prism && <div aria-hidden="true" className={styles.foldCaption}>
      <span><small>01 / 02</small> Identity system</span>
      <span className={styles.foldArrows}><i>?</i><i>?</i></span>
    </div>}
  </div>;
}

export function ContourPlaceholder({ project }: { project: GalleryProject }) {
  return <div className={styles.contour}><Artwork project={project} /></div>;
}

export function ImageOnlyProject({ project }: { project: GalleryProject }) {
  const image = <div className={styles.imageOnly}><Artwork project={project} /></div>;
  return project.href
    ? <a className={styles.imageOnlyLink} href={project.href} target="_blank" rel="noopener noreferrer" aria-label={`Open project image: ${project.alt}`}>{image}</a>
    : image;
}

export function ProjectButton({ project, pressed = false, onClick, onPointerMove }: {
  project: GalleryProject;
  pressed?: boolean;
  onClick?: ComponentProps<"button">["onClick"];
  onPointerMove?: ComponentProps<"button">["onPointerMove"];
}) {
  return (
    <button
      type="button"
      aria-label={`Explore ${project.title}: ${project.alt}`}
      aria-pressed={pressed}
      data-effect={project.effect}
      className={styles.preview}
      onClick={onClick}
      onPointerMove={onPointerMove}
    >
      <span className={styles.imagePlane}><Artwork project={project} /></span>
      {project.effect === "layers" && (
        <span className={styles.detail} aria-hidden="true"><Artwork project={project} decorative /></span>
      )}
      <span className={styles.indicator} aria-hidden="true">{pressed ? "−" : "+"}</span>
    </button>
  );
}

export function ProjectGrid({ projects, renderPreview }: {
  projects: readonly GalleryProject[];
  renderPreview: (project: GalleryProject) => ReactNode;
}) {
  return (
    <div className={styles.grid}>
      {projects.map((project) => (
        <article key={project.slug} data-project={project.slug} className={styles.card}>
          {renderPreview(project)}
        </article>
      ))}
    </div>
  );
}
