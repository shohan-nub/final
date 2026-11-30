"use client";

import DeferredProjectGrid from "./DeferredProjectGrid";
import { ImageOnlyProject, ProjectGrid } from "./ProjectGalleryLayout";
import { projects as originalProjects } from "./project-gallery-data";
import { useVisualAssets } from "./VisualAssets";
import styles from "./ProjectShowcase.module.css";
import { MagneticFlow } from "./motion-brew/magnetic-flow";

const flowCards = ["#101B36", "#53627D", "#DCE4EF", "#FF781E", "#E8EDF4", "#101B36", "#53627D", "#DCE4EF"].map((color, index) => (
  <span key={index} style={{ background: color }} />
));
const flowZones = ["north-west", "north-east", "south-west", "south-east"];

export default function ProjectShowcase() {
  const overrides = useVisualAssets();
  const projects = originalProjects.map(project => {
    const override = overrides[project.key];
    return {
      ...project, slug: project.key, originalSrc: project.src, originalAlt: project.alt,
      src: override?.url ?? project.src, alt: project.alt, href: override?.href ?? null,
    };
  });

  return (
    <section className={styles.section} id="creative-portfolio" data-home-reveal aria-labelledby="creative-portfolio-heading">
      <div className={styles.flowBackground} aria-label="Interactive magnetic flow background">
        {flowZones.map(zone => <MagneticFlow key={zone} cards={flowCards} className={`${styles.flowZone} ${styles[zone]}`} cardSize={122} follow={0.18} spacing={7} burstRadius={190} />)}
      </div>
      <div className={styles.inner}>
        <header className={styles.heading}>
          <h2 id="creative-portfolio-heading">Selected Work</h2>
          <p>Explore SparkLab&#8217;s websites, digital products, and visual identities.</p>
        </header>
        <DeferredProjectGrid projects={projects}>
          <ProjectGrid projects={projects} renderPreview={project => <ImageOnlyProject project={project} />} />
        </DeferredProjectGrid>
      </div>
    </section>
  );
}
