"use client";

import { publishProcessColors } from "@/app/admin/appearance/actions";
import { RotateCcw, Save } from "lucide-react";
import { useState } from "react";
import { WorkflowCard } from "@/app/components/WorkflowCard";
import { workflowStages } from "@/app/components/workflow-stages";
import { useSharedSiteTheme } from "@/app/components/PublicSiteSettings";
import { useProcessCardColors } from "@/app/components/useProcessCardColors";
import { processCardDefaults, processColorFields, processTextColor, type ProcessCardColors, type ProcessCardId, type ProcessColors, type ProcessColorKey } from "@/lib/portfolio/process-colors";
import { hasReadableText, validHex } from "@/lib/portfolio/theme";
import ColorPicker from "./ColorPicker";
import { PageHeading } from "./ui";
import styles from "./admin.module.css";
import processStyles from "./ProcessCards.module.css";

type Draft = Partial<Record<ProcessCardId, ProcessColors | null>>;

export default function ProcessCards() {
  const { theme, applyProcessColors } = useSharedSiteTheme();
  const saved = useProcessCardColors();
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();

  const cards = workflowStages.map((step, index) => {
    const changes = draft[step.id];
    const colors = changes === undefined ? saved[step.id] : changes ?? undefined;
    const defaults = processCardDefaults(step.id, theme.colors, theme.design);
    const fields = { ...defaults, ...colors };
    if (!colors?.text && validHex(fields.background)) {
      fields.text = processTextColor(defaults.text, fields.background);
    }
    const preview: ProcessColors = {};
    for (const [key] of processColorFields) {
      if (validHex(colors?.[key])) preview[key] = colors[key];
      else if (colors?.[key] !== undefined && saved[step.id]?.[key]) preview[key] = saved[step.id]?.[key];
    }
    const invalid = processColorFields.some(([key]) => !validHex(fields[key]));
    const lowContrast = !invalid && !hasReadableText(fields.text, fields.background);
    const changed = processColorFields.some(([key]) => colors?.[key]?.toLowerCase() !== saved[step.id]?.[key]);
    return { step, index, colors, defaults, fields, preview, invalid, lowContrast, changed };
  });

  const hasChanges = cards.some(card => card.changed);
  const hasError = cards.some(card => card.invalid || card.lowContrast);
  const hasOverrides = cards.some(card => card.colors && Object.keys(card.colors).length);

  function change(id: ProcessCardId, key: ProcessColorKey, value: string) {
    setNotice(undefined);
    setDraft(current => ({
      ...current,
      [id]: { ...(current[id] === undefined ? saved[id] : current[id]), [key]: value },
    }));
  }

  async function save() {
    if (busy || theme.loading || !hasChanges || hasError) return;
    const next: ProcessCardColors = {};
    for (const card of cards) {
      if (!card.colors || !Object.keys(card.colors).length) continue;
      // Keep explicit text colors readable when the global palette changes.
      next[card.step.id] = card.colors.text && !card.colors.background
        ? { ...card.colors, background: card.defaults.background }
        : card.colors;
    }
    setBusy(true);
    try {
      const result = await publishProcessColors(next);
      if (!result.success) {
        setNotice({ text: result.message, error: true });
        return;
      }
      applyProcessColors(result.data);
      setDraft({});
      setNotice({ text: "Process card colors published." });
    } catch {
      setNotice({ text: "The save could not be confirmed. Try again.", error: true });
    } finally {
      setBusy(false);
    }
  }

  return <>
    <PageHeading title="Process Cards" description="Customize the four interactive process cards on the homepage." />
    <div className={styles.inlineNotice}>
      <div>
        <p>Saving updates the public homepage.</p>
        <p>Reset restores the original colors in the preview. Save changes to apply the reset to the homepage.</p>
        {hasChanges && <strong>Unsaved changes</strong>}
      </div>
      <div className={processStyles.actions}>
        <button type="button" className={styles.button} disabled={busy || !hasOverrides} onClick={() => {
          setNotice(undefined);
          setDraft({ research: null, strategy: null, design: null, launch: null });
        }}><RotateCcw size={15} /> Reset all cards</button>
        <button type="button" className={styles.button + " " + styles.primary} disabled={busy || theme.loading || !hasChanges || hasError} onClick={save}>
          <Save size={15} /> Save changes
        </button>
      </div>
    </div>
    {notice && <p className={styles.themeMessage} data-error={notice.error} role={notice.error ? "alert" : "status"}>{notice.text}</p>}
    <div className={processStyles.list}>
      {cards.map(({ step, index, colors, defaults, fields, preview, invalid, lowContrast }) => <section
        key={step.id} aria-labelledby={"edit-" + step.id} className={styles.panel} data-process-editor={step.id}>
        <div className={styles.panelHead}>
          <div><h2 id={"edit-" + step.id}>{step.title}</h2><p>{step.stage}</p></div>
          <button type="button" className={styles.button} disabled={busy || !colors || !Object.keys(colors).length} onClick={() => {
            setNotice(undefined);
            setDraft(current => ({ ...current, [step.id]: null }));
          }}><RotateCcw size={15} /> Reset card</button>
        </div>
        <div className={processStyles.cardEditor}>
          <div className={styles.colorList}>
            {processColorFields.map(([key, label]) => <ColorPicker key={key} name={step.id + "-" + key} label={label}
              hex={fields[key]} preview={validHex(fields[key]) ? fields[key] : preview[key] ?? defaults[key]}
              disabled={busy} onChange={value => change(step.id, key, value)} />)}
            {invalid && <p className={styles.error} role="alert">Use six-digit HEX colors such as #242321.</p>}
            {lowContrast && <p className={styles.error} role="alert">Choose a heading and text color with more contrast against the card background.</p>}
          </div>
          <div className={processStyles.preview}>
            <WorkflowCard step={step} index={index} colors={preview} preview />
          </div>
        </div>
      </section>)}
    </div>
  </>;
}
