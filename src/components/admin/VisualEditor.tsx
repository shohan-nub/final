"use client";

import { useState, type FormEvent } from "react";
import { notifyVisualChange, useVisualAssets } from "@/app/components/VisualAssets";
import { visualSlots, type VisualOverride, type VisualSlot } from "@/lib/portfolio/visual-slots";
import { AssetPreview, Field, Modal, PageHeading } from "./ui";
import styles from "./admin.module.css";

const sections = {
  work: { title: "Selected Work Media", description: "Replace covers, edit alt text, and set optional project links." },
  video: { title: "Videos", description: "Replace the creative showreel or the service overview loop." },
  seo: { title: "SEO/GEO Images", description: "Replace the seven existing carousel images." },
  booking: { title: "Meeting Booking / CTA Media", description: "Replace the portrait beside the booking slider." },
};

function videoPreview(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && /\.mp4$/i.test(url.pathname) ? url.href : undefined;
  } catch { return undefined; }
}

function ReplacementDialog({ slot, value, enabled, close, saved }: {
  slot: VisualSlot;
  value?: VisualOverride;
  enabled: boolean;
  close: () => void;
  saved: (message: string) => void;
}) {
  const [file, setFile] = useState<File>();
  const [external, setExternal] = useState("");
  const [mode, setMode] = useState<"upload" | "link" | "bucket">("upload");
  const [alt, setAlt] = useState(value?.alt ?? slot.alt ?? "");
  const [href, setHref] = useState(value?.href ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [restoring, setRestoring] = useState(false);
  const selectedFile = mode === "upload" ? file : undefined;
  const currentUrl = value?.url ?? slot.defaultUrl;
  const previewUrl = mode === "link" ? videoPreview(external) : mode === "bucket" ? value?.bucketChoice : undefined;
  const isPreviewing = !!selectedFile || !!previewUrl;
  const canRestore = value?.customized === true;
  const ready = mode !== "upload" ? !!previewUrl : !!selectedFile ||
    (slot.section === "work" && (alt !== (value?.alt ?? slot.alt ?? "") || href !== (value?.href ?? "")));

  async function submit(intent: "save" | "restore") {
    if (!enabled || busy) return;
    const fields = new FormData();
    fields.set("slot", slot.id);
    fields.set("intent", intent);
    if (intent === "save") {
      if (selectedFile) fields.set("file", selectedFile);
      if (mode === "link") fields.set("external", external.trim());
      if (mode === "bucket") fields.set("source", "bucket");
      if (slot.section === "work") {
        fields.set("alt", alt);
        fields.set("href", href);
      }
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/visuals", { method: "POST", body: fields, cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) {
        setError(typeof result.message === "string" ? result.message : "Could not save the visual.");
        return;
      }
      notifyVisualChange();
      saved(intent === "restore" ? "Original asset restored." : "Asset published.");
    } catch {
      setError("The save could not be confirmed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit("save");
  }

  return <Modal title={slot.label} close={() => { if (!busy) close(); }}>
    <form onSubmit={onSubmit}>
      <div className={styles.dialogBody}>
        <div className={isPreviewing ? styles.visualComparison : undefined}>
          <figure>
            <figcaption>Current</figcaption>
            <div className={styles.mediaPreview}>
              <AssetPreview asset={{ name: slot.label, kind: slot.kind, url: currentUrl }}
                alt={value?.alt ?? slot.alt} fallbackUrl={slot.defaultUrl} playback />
            </div>
          </figure>
          {isPreviewing && <figure>
            <figcaption>Replacement preview</figcaption>
            <div className={styles.mediaPreview}>
              <AssetPreview asset={{ name: slot.label, kind: slot.kind, url: previewUrl, file: selectedFile }} alt={alt} playback />
            </div>
          </figure>}
        </div>
        {(slot.kind === "video" || slot.section === "work") && <Field label="Replacement source">
          <select value={mode} disabled={busy} onChange={event => {
            const value = event.target.value;
            setMode(value === "link" || value === "bucket" ? value : "upload");
            setFile(undefined);
          }}>
            <option value="upload">{slot.kind === "video" ? "Upload MP4" : "Upload image"}</option>
            {slot.kind === "video" && <option value="link">Direct MP4 link</option>}
            {slot.section === "work" && <option value="bucket" disabled={!value?.bucketChoice}>Verified Storage original</option>}
          </select>
        </Field>}
        {mode === "link" ? <Field key="video-url" label="Video URL">
          <input value={external} type="url" placeholder="https://example.com/video.mp4" maxLength={2048}
            onChange={event => setExternal(event.target.value)} disabled={busy} />
        </Field> : mode === "upload" && <Field key="file" label={slot.kind === "video" ? "Replacement video" : "Replacement image"}
          hint={slot.kind === "video" ? "MP4, up to 40 MB." : "WebP, JPEG, or PNG, up to 2 MB."}>
          <input type="file" accept={slot.kind === "video" ? "video/mp4" : "image/webp,image/jpeg,image/png"}
            onChange={event => setFile(event.target.files?.[0])} disabled={busy} />
        </Field>}
        {slot.section === "work" && <>
          <Field label="Image alt text"><input value={alt} onChange={event => setAlt(event.target.value)} maxLength={300} required disabled={busy} /></Field>
          <Field label="External project link (optional)"><input type="url" value={href} onChange={event => setHref(event.target.value)}
            placeholder="https://" maxLength={2048} disabled={busy} /></Field>
        </>}
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>
      <div className={styles.dialogActions + " " + styles.visualActions}>
        {restoring && <span role="status">Use the original asset?</span>}
        {enabled && canRestore && <button className={styles.button} type="button" disabled={busy} onClick={() => {
          if (restoring) void submit("restore"); else setRestoring(true);
        }}>{restoring ? "Confirm restore" : "Restore original"}</button>}
        <button className={styles.button} type="button" onClick={close} disabled={busy}>Cancel</button>
        <button className={styles.button + " " + styles.primary} type="submit" disabled={!enabled || !ready || busy}>
          {busy ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  </Modal>;
}

export default function VisualEditor({ section, enabled }: { section: VisualSlot["section"]; enabled: boolean }) {
  const overrides = useVisualAssets();
  const [selected, setSelected] = useState<VisualSlot>();
  const [message, setMessage] = useState("");
  const { title, description } = sections[section];
  return <>
    <PageHeading title={title} description={description} />
    <p className={styles.inlineNotice}>{enabled ? "Changes apply to the public website." : "Preview mode."}</p>
    {message && <p className={styles.themeMessage} role="status">{message}</p>}
    <div className={styles.mediaGrid}>
      {visualSlots.filter(slot => slot.section === section).map(slot => {
        const value = overrides[slot.id];
        return <article className={styles.mediaCard} key={slot.id} data-visual-slot={slot.id}>
          <div className={styles.mediaPreview}><AssetPreview alt={value?.alt ?? slot.alt} fallbackUrl={slot.defaultUrl}
            asset={{ kind: slot.kind, name: slot.label, url: value?.url ?? slot.defaultUrl }} /></div>
          <div className={styles.visualTile}>
            <h2>{slot.label}</h2>
            <button className={styles.button} type="button" aria-label={`Edit ${slot.label}`} onClick={() => { setMessage(""); setSelected(slot); }}>
              {enabled ? "Edit asset" : "Preview asset"}
            </button>
          </div>
        </article>;
      })}
    </div>
    {selected && <ReplacementDialog slot={selected} value={overrides[selected.id]} enabled={enabled}
      close={() => setSelected(undefined)} saved={text => { setSelected(undefined); setMessage(text); }} />}
  </>;
}
