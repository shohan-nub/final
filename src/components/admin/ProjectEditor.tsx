"use client";

import { Eye, Plus, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { useWorkspace } from "./WorkspaceProvider";
import { acceptAssets, AssetPreview, Field, Modal, Reorder } from "./ui";
import { assetFromFile, slugify, type AdminMedia, type AdminProject } from "./workspace";
import styles from "./admin.module.css";

export default function ProjectEditor({ project, close }: { project: AdminProject; close: () => void }) {
  const { data, commit } = useWorkspace();
  const [draft, setDraft] = useState(project);
  const [tech, setTech] = useState(project.technologies.join(", "));
  const [manualSlug, setManualSlug] = useState(!!project.id);
  const [sortOrder, setSortOrder] = useState(String(project.sortOrder));
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<AdminMedia>();
  const [gallery, setGallery] = useState(() => data.media.filter(item => item.projectId === project.id).sort((a, b) => a.order - b.order));
  const update = <K extends keyof AdminProject,>(key: K, value: AdminProject[K]) => setDraft(item => ({ ...item, [key]: value }));
  function files(selected: FileList | null, cover: boolean) {
    if (!selected?.length) return;
    try {
      const assets = Array.from(selected, assetFromFile);
      setError("");
      if (cover) {
        if (assets[0].kind !== "image") throw new Error("Choose an image for the cover.");
        update("cover", assets[0]);
        return;
      }
      setGallery(items => [...items, ...assets.map((asset, index) => ({
        id: crypto.randomUUID(), projectId: project.id, asset, altText: "", caption: "", order: (items.length + index + 1) * 10,
      }))]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to read the file."); }
  }

  function moveMedia(index: number, direction: number) {
    setGallery(items => {
      const updated = [...items];
      [updated[index], updated[index + direction]] = [updated[index + direction], updated[index]];
      return updated;
    });
  }

  function editMedia(id: string, fields: Partial<AdminMedia>) {
    setGallery(items => items.map(item => item.id === id ? { ...item, ...fields } : item));
  }

  return <Modal wide title={project.id ? "Edit project" : "Add project"} description="Changes are saved to this browser preview." close={close}>
    <form onSubmit={event => {
      event.preventDefault();
      if (commit({
        type: "project",
        project: { ...draft, sortOrder: Number(sortOrder), technologies: [...new Set(tech.split(",").map(item => item.trim()).filter(Boolean))] },
        media: gallery.map((item, index) => ({ ...item, order: (index + 1) * 10 })),
      }, setError)) close();
    }}>
      <div className={styles.dialogBody}>
        <div className={styles.formGrid}>
          <Field label="Title"><input required maxLength={160} value={draft.title} onChange={event => {
            const title = event.target.value;
            setDraft(item => ({ ...item, title, slug: manualSlug ? item.slug : slugify(title) }));
          }} /></Field>
          <Field label="Slug" hint="Use lowercase letters, numbers, and hyphens."><input required maxLength={120} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={draft.slug} onChange={event => { setManualSlug(true); update("slug", event.target.value); }} /></Field>
          <Field label="Description" wide><textarea rows={3} value={draft.description ?? ""} onChange={event => update("description", event.target.value)} /></Field>
          <Field label="Category"><select value={draft.categoryId ?? ""} onChange={event => update("categoryId", event.target.value || null)}><option value="">Uncategorized</option>{data.categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field>
          <Field label="Technologies" hint="Separate technologies with commas."><input value={tech} onChange={event => setTech(event.target.value)} /></Field>
          <Field label="Live URL"><input type="url" placeholder="https://" value={draft.liveUrl ?? ""} onChange={event => update("liveUrl", event.target.value)} /></Field>
          <Field label="GitHub URL"><input type="url" placeholder="https://github.com/…" value={draft.githubUrl ?? ""} onChange={event => update("githubUrl", event.target.value)} /></Field>
          <Field label="Publication status"><select value={draft.publishedAt ? "published" : "draft"} onChange={event => update("publishedAt", event.target.value === "published" ? (project.publishedAt ?? new Date().toISOString()) : null)}><option value="draft">Draft</option><option value="published">Published</option></select></Field>
          <Field label="Display order"><input type="number" min={0} max={2147483647} step={1} required value={sortOrder} onChange={event => setSortOrder(event.target.value)} /></Field>
        </div>
        <div className={styles.formSection}>
          <h3>Cover image</h3>
          <div className={styles.coverFields}>
            <div className={styles.coverPreview}><AssetPreview asset={draft.cover} alt={draft.coverAlt ?? ""} /></div>
            <div className="grid content-start gap-3">
              <label className={styles.uploadButton}><Upload size={15} /> {draft.cover ? "Replace image" : "Choose image"}<input className="sr-only" type="file" accept="image/webp,image/jpeg,image/png" onChange={event => { files(event.target.files, true); event.target.value = ""; }} /></label>
              {draft.cover && <small className={styles.muted}>{draft.cover.name}</small>}
              <Field label="Cover alt text" hint="Required to mark this project published."><input maxLength={300} value={draft.coverAlt ?? ""} onChange={event => update("coverAlt", event.target.value)} /></Field>
              {draft.cover && <button type="button" className={styles.textLink} onClick={() => setDraft(item => ({ ...item, cover: null, coverAlt: "" }))}>Remove cover</button>}
            </div>
          </div>
        </div>
        <div className={styles.formSection}>
          <div className={styles.inlineHeading}><h3>Project gallery</h3><label className={styles.uploadButton}><Plus size={15} /> Add media<input className="sr-only" type="file" multiple accept={acceptAssets} onChange={event => { files(event.target.files, false); event.target.value = ""; }} /></label></div>
          {gallery.length === 0 && <p className={styles.muted}>Add images or an MP4 to this project.</p>}
          {gallery.map((item, index) => <div className={styles.galleryItem} key={item.id}>
            <button type="button" className={styles.thumbnail} onClick={() => setPreview(item)} aria-label={`Preview ${item.asset.name}`}><AssetPreview asset={item.asset} /></button>
            <div><strong>{item.asset.name}</strong><div className={styles.formGrid}>
              <Field label="Alt text"><input value={item.altText} onChange={event => editMedia(item.id, { altText: event.target.value })} /></Field>
              <Field label="Caption"><input value={item.caption} onChange={event => editMedia(item.id, { caption: event.target.value })} /></Field>
            </div></div>
            <div className={styles.rowActions}><Reorder item={item} index={index} count={gallery.length} move={direction => moveMedia(index, direction)} /><button type="button" className={styles.iconButton} aria-label={`Remove ${item.asset.name}`} onClick={() => setGallery(items => items.filter(media => media.id !== item.id))}><Trash2 size={16} /></button></div>
          </div>)}
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>
      <div className={styles.dialogActions}><button className={styles.button} type="button" onClick={close}>Cancel</button><button className={`${styles.button} ${styles.primary}`} type="submit">Save project</button></div>
    </form>
    {preview && <Modal title={preview.asset.name} close={() => setPreview(undefined)}>
      <div className={styles.dialogBody}><div className={styles.mediaPreview}><AssetPreview asset={preview.asset} alt={preview.altText} playback /></div></div>
      <div className={styles.dialogActions}><button type="button" className={styles.button} onClick={() => setPreview(undefined)}><Eye size={15} /> Back to gallery</button></div>
    </Modal>}
  </Modal>;
}
