"use client";

import { ArrowUpRight, Check, RotateCcw, Save } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { WebsiteColors } from "@/lib/portfolio/management-types";
import { colorKeys, hasReadableThemeText, themeVariables, type ThemeDesign } from "@/lib/portfolio/theme";
import { colorFields, defaultColors, themes, validHex } from "./themes";
import { Modal, PageHeading } from "./ui";
import ColorPicker from "./ColorPicker";
import { usePublishedTheme } from "./usePublishedTheme";
import styles from "./admin.module.css";

const samePalette = (left: WebsiteColors, right: WebsiteColors) =>
  colorFields.every(([key]) => left[key].toLowerCase() === right[key].toLowerCase());

function WebsitePreview({ colors, small = false }: { colors: WebsiteColors; small?: boolean }) {
  const variables = Object.fromEntries(colorKeys.map(key => [themeVariables[key], colors[key]])) as CSSProperties;

  if (small) return <span className={styles.miniTheme} style={variables} aria-hidden="true">
    <i /><b /><b /><span><i /><i /><i /><i /><i /><i /><i /></span>
  </span>;

  return <div className={styles.themePreview} style={variables}>
    <div className={styles.themePreviewBar}><span>✦ SparkLab</span><small>Studio · Services · About</small></div>
    <div className={styles.themePreviewBody}><span>Creative technology studio</span><h3>Ideas Without<br /><em>Borders.</em></h3>
      <p>Building software and AI automation for businesses worldwide.</p>
      <span className={styles.themeCta}>Explore our work <ArrowUpRight size={15} /></span>
    </div>
    <div className={styles.themePreviewFoot}><strong>Selected work</strong><div><i /><i /><i /></div></div>
  </div>;
}

function OriginalPreview({ colors }: { colors: WebsiteColors }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const target = frame.current;
    if (!target) return;
    const send = () => target.contentWindow?.postMessage({
      type: "sparklab-appearance-preview", preference: { ...colors, design: "og" },
    }, location.origin);
    function ready(event: MessageEvent) {
      if (event.source === target?.contentWindow && event.origin === location.origin && event.data === "sparklab-appearance-ready") send();
    }
    send();
    target.addEventListener("load", send);
    window.addEventListener("message", ready);
    return () => {
      target.removeEventListener("load", send);
      window.removeEventListener("message", ready);
    };
  }, [colors]);
  return <iframe ref={frame} src="/#appearance-preview" title="OG Theme live homepage preview" className={styles.originalThemePreview} />;
}

function ThemePresetCard({ theme, selected, apply, disabled }: {
  theme: typeof themes[number]; selected: boolean; apply: () => void; disabled: boolean;
}) {
  return <button type="button" className={styles.preset} aria-pressed={selected} disabled={disabled} onClick={apply}>
    <WebsitePreview colors={theme.colors} small />
    <span className={styles.presetName}>{theme.name}{selected && <Check size={15} aria-hidden />}</span>
  </button>;
}

export default function Appearance() {
  const { theme, busy, error, confirmation, retry, publish } = usePublishedTheme();
  const [draft, setDraft] = useState<Partial<WebsiteColors>>({});
  const [designDraft, setDesignDraft] = useState<ThemeDesign>();
  const design = designDraft ?? theme.design;
  const [reset, setReset] = useState(false);
  const baseline = theme.colors;
  const colors = { ...baseline, ...draft };
  const preview = { ...colors };
  for (const key of colorKeys) if (!validHex(preview[key])) preview[key] = baseline[key];
  const invalid = colorFields.some(([key]) => !validHex(colors[key]));
  const canPublish = !busy && !theme.loading;
  const hasChanges = design !== theme.design || !samePalette(baseline, colors);
  const activeTheme = themes.find(preset => (preset.design ?? "modern") === theme.design && samePalette(baseline, preset.colors))?.name ?? (theme.design === "og" ? "OG Theme · Custom" : "Custom");

  async function apply(colorsToPublish: WebsiteColors, nextDesign: ThemeDesign) {
    if (await publish(colorsToPublish, nextDesign)) {
      setDraft({});
      setDesignDraft(undefined);
    }
  }

  return <>
    <PageHeading title="Appearance" description="Preview the seven colors used across SparkLab." />
    <div className={styles.inlineNotice}>
      <div role="status">
        {theme.loading ? "Loading the active theme…" : <>Active theme <strong>{activeTheme}</strong></>}
        {hasChanges && <> <span className={styles.themeDraft}>Unsaved changes</span></>}
        <p>Saving updates the public website.</p>
        {theme.readFailed && <p>The settings service could not be read. The current palette is still in use.</p>}
      </div>
      {!theme.loading && theme.readFailed && <button type="button" className={styles.button} onClick={retry}>Retry</button>}
    </div>
    {error && <p className={styles.themeMessage} data-error="true" role="alert">{error}</p>}
    {confirmation && !hasChanges && <p className={styles.themeMessage} role="status">{confirmation}</p>}
    <section aria-labelledby="theme-presets">
      <div className={styles.sectionHeading}><h2 id="theme-presets">Ready-made themes</h2><p>Choose a starting point for your palette.</p></div>
      <div className={styles.presetGrid}>{themes.map(theme =>
        <ThemePresetCard key={theme.name} theme={theme} selected={design === (theme.design ?? "modern") && samePalette(colors, theme.colors)} disabled={busy} apply={() => {
          setDesignDraft(theme.design ?? "modern");
          setDraft(theme.colors);
        }} />
      )}</div>
    </section>
    <section className={styles.themeColumns} aria-label="Customize the theme">
      <div className={styles.panel}>
        <div className={styles.panelHead}><div><h2>Customize colors</h2><p>Adjust the seven colors used across the public site.</p></div></div>
        <div className={styles.colorList}>
          {colorFields.map(([key, label]) => <ColorPicker key={key} name={key} label={label} hex={colors[key]}
            preview={preview[key]} disabled={busy} onChange={value => setDraft(item => ({ ...item, [key]: value }))} />)}
          {invalid && <p className={styles.error} role="alert">Use six-digit hex values such as #d96b32.</p>}
          {!invalid && hasChanges && !hasReadableThemeText(preview) &&
            <p className={styles.error} role="status">Some text colors have low contrast against the background or surface.</p>}
        </div>
        <div className={styles.panelActions}>
          <button type="button" className={styles.button} disabled={!canPublish || (!hasChanges && theme.design === "modern" && samePalette(baseline, defaultColors))}
            onClick={() => setReset(true)}>
            <RotateCcw size={15} /> Reset to default
          </button>
          <button type="button" className={styles.button + " " + styles.primary} disabled={!canPublish || invalid || !hasChanges} onClick={() => void apply(colors, design)}>
            <Save size={15} /> {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
      <div className={styles.panel}>
        <div className={styles.panelHead}><div><h2>Live preview</h2><p>See how your colors read together.</p></div></div>
        <div className={styles.previewInset}>{design === "og" ? <OriginalPreview colors={preview} /> : <WebsitePreview colors={preview} />}</div>
      </div>
    </section>
    {reset && <Modal title="Reset to Ocean Blue?" description="This saves the original SparkLab colors to the public website." close={() => setReset(false)}>
      <div className={styles.dialogActions}>
        <button type="button" className={styles.button} onClick={() => setReset(false)}>Cancel</button>
        <button type="button" className={styles.button + " " + styles.primary} onClick={() => {
          setReset(false);
          void apply(defaultColors, "modern");
        }}>Save Ocean Blue</button>
      </div>
    </Modal>}
  </>;
}
