"use client";

import { useId, type CSSProperties } from "react";
import { processCardDefaults, processTextColor, type ProcessColors } from "@/lib/portfolio/process-colors";
import { themeVariables } from "@/lib/portfolio/theme";
import { useSharedSiteTheme } from "./PublicSiteSettings";
import { DeferredWorkflowVisual } from "./WorkflowMotion";
import styles from "./WorkflowVisuals.module.css";
import { workflowStages } from "./workflow-stages";
import { useProcessCardColors } from "./useProcessCardColors";

export function WorkflowCard({ step, index, colors, preview = false }: {
  step: (typeof workflowStages)[number];
  index: number;
  colors?: ProcessColors;
  preview?: boolean;
}) {
  const previewHeadingId = useId();
  const headingId = preview ? previewHeadingId : "workflow-" + step.id;
  const { theme } = useSharedSiteTheme();
  const defaults = processCardDefaults(step.id, theme.colors, theme.design);
  const background = colors?.background ?? (colors?.text ? defaults.background : undefined);
  const text = background ? processTextColor(colors?.text ?? defaults.text, background) : undefined;
  const variables = preview
    ? Object.fromEntries(Object.entries(themeVariables).map(([key, name]) => [name, theme.colors[key as keyof typeof theme.colors]]))
    : {};

  return <article className={"capability-card capability-card-" + step.tone + (preview ? " process-card-preview " + styles.previewCard : "")}
    data-process-card={step.id} data-process-surface={background ? "" : undefined}
    data-process-panel={colors?.panel ? "" : undefined} data-process-gradient={colors?.panel || colors?.start || colors?.end || colors?.accent ? "" : undefined} aria-labelledby={headingId}
    style={{
      ...variables, "--process-background": background, "--process-text": text, "--process-panel": colors?.panel,
      "--process-start": colors?.start, "--process-end": colors?.end, "--process-accent": colors?.accent,
    } as CSSProperties}>
    <div className={"capability-surface " + styles.surface}>
      <div className={"capability-copy " + styles.copy}>
        <p className="capability-label">{step.stage}<span>{String(index + 1).padStart(2, "0")} / 04</span></p>
        <h3 id={headingId}>{step.title}</h3>
        <ul className={styles.points} role="list">
          {step.points.map(point => <li key={point}>{point}</li>)}
        </ul>
      </div>
      <DeferredWorkflowVisual stage={step.id} colors={colors} />
    </div>
  </article>;
}

export function WorkflowCards() {
  const colors = useProcessCardColors();
  return workflowStages.map((step, index) => <WorkflowCard key={step.id} step={step} index={index} colors={colors[step.id]} />);
}
