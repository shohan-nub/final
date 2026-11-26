"use client";

import { getImageProps } from "next/image";
import { lazy, Suspense, useMemo, useState, type PointerEvent } from "react";
import { motion, useSpring, useTransform } from "motion/react";
import { TiltCard } from "./motion-brew/tilt-card";
import { useReducedMotionPreference } from "./motion-brew/useReducedMotionPreference";
import { Artwork, ContourPlaceholder, detailSizes, FoldPlaceholder, ProjectButton, ProjectGrid, tileSizes } from "./ProjectGalleryLayout";
import { assetPath } from "./project-gallery-data";
import type { GalleryProject } from "./project-gallery-data";
import styles from "./ProjectShowcase.module.css";

const DuoFlip = lazy(() => import("./motion-brew/duo-flip").then(module => ({ default: module.DuoFlip })));
const ContourFeatureCard = lazy(() => import("./motion-brew/contour-feature-card").then(module => ({ default: module.ContourFeatureCard })));

function responsiveView(src: string, alt: string, sizes = tileSizes) {
  const { props } = getImageProps({ src, alt, fill: true, sizes, unoptimized: !src.startsWith("/creative-portfolio-gallery/") });
  return { src: props.src, srcSet: props.srcSet, sizes: props.sizes, alt };
}

function ProjectFold({ project }: { project: GalleryProject }) {
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const { effect, originalSrc, originalAlt } = project;
  const fallback = failedSources.includes(project.src);
  const src = fallback ? originalSrc : project.src;
  const alt = fallback ? originalAlt : project.alt;
  const originalDetail = assetPath("soltek-logo");
  const detail = originalDetail;
  const prism = effect === "prism";
  const images = useMemo(() => prism ? [
    { ...responsiveView(src, alt), label: "Identity system" },
    { ...responsiveView(detail, "Soltek logo on a monochrome architectural photograph"), label: "Logo study" },
  ] : [
    responsiveView(src, alt, detailSizes),
    { ...responsiveView(src, src === originalSrc ? "Detail of the Nexr watch interface and surrounding brand artwork" : `Detail of ${alt}`, detailSizes), zoom: 1.85, focus: [0.62, 0.59] as const },
  ], [src, alt, prism, detail, originalSrc]);

  return (
    <Suspense fallback={<FoldPlaceholder project={project} />}>
      <DuoFlip
        images={images}
        onImageError={index => {
          const failed = prism && index === 1 ? detail : src;
          if (failed !== originalSrc && failed !== originalDetail) {
            setFailedSources(sources => sources.includes(failed) ? sources : [...sources, failed]);
          }
        }}
        label={prism ? "Soltek identity views" : "Nexr project and design detail"}
        autoplay={false}
        compact={!prism}
        aspect={prism ? 1.76 : 1.62}
        radius={prism ? 15 : 16}
        flare={prism ? 0.14 : 0.25}
        glass={prism ? 0.63 : 0.32}
        prism={prism}
        blur={prism ? 12 : 6}
        thickness={prism ? 0.65 : 0.92}
        duration={prism ? 1 : 0.9}
        className={styles.fold}
        controlClassName={prism ? undefined : styles.indicator}
      />
    </Suspense>
  );
}

const layerSpring = { stiffness: 230, damping: 27, mass: 0.82 };
const tiltSpring = { stiffness: 225, damping: 24, mass: 0.82 };
function trackPointer(event: PointerEvent<HTMLButtonElement>) {
  if (event.pointerType === "touch") return;
  const surface = event.currentTarget;
  const { left, top, width, height } = surface.getBoundingClientRect();
  const x = Math.max(0, Math.min(1, (event.clientX - left) / width));
  const y = Math.max(0, Math.min(1, (event.clientY - top) / height));
  surface.style.setProperty("--x", `${x * 100}%`);
  surface.style.setProperty("--y", `${y * 100}%`);
  surface.style.setProperty("--shift-x", `${(x - 0.5) * 14}px`);
  surface.style.setProperty("--shift-y", `${(y - 0.5) * 10}px`);
}

function DepthPreview({ project }: { project: GalleryProject }) {
  const reduced = useReducedMotionPreference();
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const x = useSpring(0.45, layerSpring);
  const y = useSpring(-0.35, layerSpring);
  const open = useSpring(0, layerSpring);
  const nearX = useTransform(() => x.get() * open.get() * 22);
  const nearY = useTransform(() => y.get() * open.get() * 16 - open.get() * 7);
  const farX = useTransform(() => -x.get() * open.get() * 13);
  const farY = useTransform(() => -y.get() * open.get() * 11 + open.get() * 6);
  const nearZ = useTransform(open, [0, 1], [0, 77]);
  const rearOpacity = useTransform(open, [0, 1], [0, 0.8]);

  const aim = (event: PointerEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, 2 * (event.clientX - rect.left) / rect.width - 1));
    const ny = Math.max(-1, Math.min(1, 2 * (event.clientY - rect.top) / rect.height - 1));
    x.set(nx);
    y.set(ny);
  };

  return (
    <button
      type="button"
      aria-label={`Explore ${project.title}: ${project.alt}`}
      aria-pressed={pressed}
      data-effect="depth"
      className={styles.preview}
      onPointerEnter={(event) => {
        if (reduced || event.pointerType === "touch") return;
        aim(event);
        setHovered(true);
        open.set(1);
      }}
      onPointerMove={(event) => {
        if (!reduced && event.pointerType !== "touch") aim(event);
      }}
      onPointerLeave={() => {
        setHovered(false);
        open.set(pressed ? 1 : 0);
      }}
      onClick={() => {
        setPressed(!pressed);
        open.set(!pressed || hovered ? 1 : 0);
      }}
    >
      <motion.span className={styles.depthRear} aria-hidden="true" style={reduced ? { opacity: pressed ? 0.8 : 0 } : { x: farX, y: farY, opacity: rearOpacity }}>
        <Artwork project={project} decorative />
      </motion.span>
      <motion.span className={styles.imagePlane} style={reduced ? undefined : { x: nearX, y: nearY, z: nearZ }}>
        <Artwork project={project} />
      </motion.span>
      <span className={styles.indicator} aria-hidden="true">{pressed ? "−" : "+"}</span>
    </button>
  );
}

function ProjectPreview({ project }: { project: GalleryProject }) {
  const [pressed, setPressed] = useState(false);

  if (project.effect === "depth") {
    return <DepthPreview project={project} />;
  }

  if (project.effect === "prism" || project.effect === "fold") {
    return <ProjectFold project={project} />;
  }

  if (project.effect === "contour") {
    return (
      <Suspense fallback={<ContourPlaceholder project={project} />}>
        <ContourFeatureCard
          className={styles.contour}
          interactiveLabel={`Ripple the contours around ${project.title}. ${project.alt}`}
          color="#a56849"
          lines={10}
          speed={0}
          lift={0.72}
        >
          <Artwork project={project} />
        </ContourFeatureCard>
      </Suspense>
    );
  }

  const control = <ProjectButton
    project={project}
    pressed={pressed}
    onClick={() => setPressed(value => !value)}
    onPointerMove={project.effect === "light" ? trackPointer : undefined}
  />;

  if (project.effect === "tilt") {
    return (
      <TiltCard className={styles.tilt} maxTilt={15} glareOpacity={0.46} hoverScale={1.035} perspective={720} spring={tiltSpring} pressed={pressed}>
        {control}
      </TiltCard>
    );
  }

  return control;
}

export default function ProjectGalleryEffects({ projects }: { projects: readonly GalleryProject[] }) {
  return <ProjectGrid projects={projects} renderPreview={project => <ProjectPreview project={project} />} />;
}
