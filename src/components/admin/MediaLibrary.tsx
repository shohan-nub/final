"use client";

import { CloudUpload, Film, Images, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { useWorkspace } from "./WorkspaceProvider";
import { acceptAssets, AssetPreview, Confirm, Empty, Field, fileSize, Modal, PageHeading } from "./ui";
import { assetFromFile, type AdminMedia, type Asset } from "./workspace";
import styles from "./admin.module.css";

function MediaEditor({ files, item, close, saved }: { files?: Asset[]; item?: AdminMedia; close: () => void; saved?: () => void }) {
  const { data, commit } = useWorkspace();
  const [project, setProject] = useState(item?.projectId ?? "");
  const [error, setError] = useState("");
  const [metadata, setMetadata] = useState(() => (item ? [item] : (files ?? [])).map(() => ({
    altText: item?.altText ?? "", caption: item?.caption ?? "",
  })));
  const assets = item ? [item.asset] : (files ?? []);
  const single = assets[0];
  return <Modal title={item ? "Media details" : "Add media"} description="Files and assignments are saved to this browser preview." close={close}>
    <form onSubmit={event => {
      event.preventDefault();
      const existing = data.media.filter(media => media.projectId === project);
      const last = Math.max(0, ...existing.map(media => media.order));
      const media = assets.map((asset, index) => ({
        id: item?.id ?? crypto.randomUUID(), projectId: project, asset,
        altText: metadata[index].altText.trim(), caption: metadata[index].caption.trim(),
        order: item?.projectId === project ? item.order : last + (index + 1) * 10,
      }));
      if (commit({ type: "media", media }, setError)) { saved?.(); close(); }
    }}>
      <div className={styles.dialogBody}>
        {assets.length === 1 && <div className={styles.mediaPreview}><AssetPreview asset={single} alt={metadata[0].altText} playback /></div>}
        {assets.length === 1 && <p className={styles.fileInfo}><strong>{single.name}</strong> · {single.kind.toUpperCase()}{single.size !== undefined && ` · ${fileSize(single.size)}`}</p>}
        <div className={styles.formGrid}>
          <Field label="Assign to project" wide><select value={project} required onChange={event => setProject(event.target.value)}><option value="" disabled>Select a project</option>{data.projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}</select></Field>
        </div>
        {assets.map((asset, index) => <fieldset className={styles.mediaFields} key={index}>
          {assets.length > 1 && <legend>{asset.name} <small>{fileSize(asset.size)}</small></legend>}
          <div className={styles.formGrid}>
            <Field label="Alt text"><input maxLength={300} value={metadata[index].altText} onChange={event => {
              const value = event.target.value;
              setMetadata(items => items.map((entry, i) => i === index ? { ...entry, altText: value } : entry));
            }} /></Field>
            <Field label="Caption"><input maxLength={1000} value={metadata[index].caption} onChange={event => {
              const value = event.target.value;
              setMetadata(items => items.map((entry, i) => i === index ? { ...entry, caption: value } : entry));
            }} /></Field>
          </div>
        </fieldset>)}
        {error && <p className={styles.error} role="alert">{error}</p>}
        {!data.projects.length && <p className={styles.error}>Create a project before assigning media.</p>}
      </div>
      <div className={styles.dialogActions}><button className={styles.button} type="button" onClick={close}>Cancel</button><button className={`${styles.button} ${styles.primary}`} disabled={!data.projects.length} type="submit">{item ? "Save details" : "Add to preview"}</button></div>
    </form>
  </Modal>;
}

function MediaUploadZone({ select }: { select: (list: FileList | null) => void }) {
  const [dragging, setDragging] = useState(false);
  return <label className={styles.drop} data-dragging={dragging}
    onDragOver={event => { event.preventDefault(); if (event.dataTransfer.types.includes("Files")) setDragging(true); }}
    onDragLeave={event => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
    onDrop={event => { event.preventDefault(); setDragging(false); select(event.dataTransfer.files); }}>
    <span className={styles.emptyIcon}><CloudUpload size={24} /></span>
    <strong>Drop files here or <em>browse</em></strong><small>WebP, JPEG, PNG up to 2 MB · MP4 up to 40 MB</small>
    <input className="sr-only" type="file" accept={acceptAssets} multiple onChange={event => { select(event.target.files); event.target.value = ""; }} />
  </label>;
}

export default function MediaLibrary() {
  const { data, commit } = useWorkspace();
  const [kind, setKind] = useState<"all" | "image" | "video">("all");
  const [error, setError] = useState("");
  const [files, setFiles] = useState<Asset[]>();
  const [active, setActive] = useState<AdminMedia>();
  const [remove, setRemove] = useState<AdminMedia>();
  const visible = data.media.filter(item => kind === "all" || item.asset.kind === kind);

  function select(list: FileList | null) {
    if (!list?.length) return;
    try { setFiles(Array.from(list, assetFromFile)); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to read those files."); }
  }

  return <>
    <PageHeading title="Media Library" description="Organize the images and videos used across your projects." action={
      <label className={`${styles.button} ${styles.primary} ${styles.uploadButton}`}><Upload size={16} /> Upload media<input type="file" className="sr-only" accept={acceptAssets} multiple onChange={event => { select(event.target.files); event.target.value = ""; }} /></label>
    } />
    <MediaUploadZone select={select} />
    {error && <p className={styles.error} role="alert">{error}</p>}
    <div className={styles.mediaToolbar}><div className={styles.tabs} aria-label="Filter media">
      {(["all", "image", "video"] as const).map(tab => <button type="button" key={tab} aria-pressed={tab === kind} onClick={() => setKind(tab)}>{tab === "all" ? "All media" : tab === "image" ? "Images" : "Videos"}</button>)}
    </div><span className={styles.muted}>{visible.length} files</span></div>
    {visible.length ? <section className={styles.mediaGrid} aria-label="Media files">
      {visible.map(item => <article key={item.id} className={styles.mediaCard}>
        <button className={styles.mediaArt} type="button" onClick={() => setActive(item)} aria-label={`Preview ${item.asset.name}`}><AssetPreview asset={item.asset} />
          <span className={styles.mediaBadge}>{item.asset.kind === "video" ? <Film size={13} /> : <Images size={13} />}{item.asset.kind === "video" ? "Video" : "Image"}</span>
        </button>
        <div className={styles.mediaCaption}><div><button type="button" onClick={() => setActive(item)}>{item.asset.name}</button><small>{data.projects.find(project => project.id === item.projectId)?.title ?? "Unassigned"}{item.asset.size !== undefined && ` · ${fileSize(item.asset.size)}`}</small></div>
          <button className={styles.iconButton} type="button" title="Delete media" aria-label={`Delete ${item.asset.name}`} onClick={() => setRemove(item)}><Trash2 size={16} /></button>
        </div>
      </article>)}
    </section> : <div className={styles.panel}><Empty title={kind === "all" ? "No media yet" : `No ${kind}s yet`} description="Upload files and assign them to a project to see them here." /></div>}
    {files && <MediaEditor files={files} close={() => setFiles(undefined)} saved={() => setKind("all")} />}
    {active && <MediaEditor item={active} close={() => setActive(undefined)} />}
    {remove && <Confirm title="Delete media?" description={`${remove.asset.name} will be removed from its project in this browser preview.`} close={() => setRemove(undefined)}
      confirm={() => { if (commit({ type: "deleteMedia", id: remove.id })) setRemove(undefined); }} />}
  </>;
}
