"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { ManagedMedia, ManagedProject } from "@/lib/portfolio/management-types";
import type { ProjectCategory } from "@/lib/portfolio/types";
import { Field, PageHeading } from "./ui";
import { notifyVisualChange } from "@/app/components/VisualAssets";
import styles from "./admin.module.css";
import layout from "./Catalog.module.css";

type Records = { projects: ManagedProject[]; categories: ProjectCategory[] };

async function catalog<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store" });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || "The operation could not be completed.");
  return result.data;
}

function Operation({ value, children }: { value: string; children: string }) {
  return <button type="submit" name="operation" value={value} className={styles.button}>{children}</button>;
}

function ProjectFields({ project, categories }: { project?: ManagedProject; categories: ProjectCategory[] }) {
  return <>
    <Field label="Title"><input name="title" defaultValue={project?.title} required maxLength={160} /></Field>
    <Field label="Slug"><input name="slug" defaultValue={project?.slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={120} /></Field>
    <Field label="Description"><textarea name="description" defaultValue={project?.description ?? ""} /></Field>
    <Field label="Category"><select name="categoryId" defaultValue={project?.categoryId ?? ""}>
      <option value="">No category</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
    </select></Field>
    <Field label="Technologies" hint="Separate names with commas."><input name="technologies" defaultValue={project?.technologies.join(", ")} /></Field>
    <Field label="Display order"><input type="number" name="sortOrder" defaultValue={project?.sortOrder ?? 0} min={0} required /></Field>
    <Field label="Live URL"><input type="url" name="liveUrl" defaultValue={project?.liveUrl ?? ""} /></Field>
    <Field label="GitHub URL"><input type="url" name="githubUrl" defaultValue={project?.githubUrl ?? ""} /></Field>
  </>;
}

function MediaFields({ media }: { media?: ManagedMedia }) {
  return <>
    <Field label="Alt text"><input name="altText" defaultValue={media?.altText ?? ""} maxLength={300} /></Field>
    <Field label="Caption"><input name="caption" defaultValue={media?.caption ?? ""} maxLength={1000} /></Field>
  </>;
}

export default function Catalog({ categoriesOnly = false }: { categoriesOnly?: boolean }) {
  const [records, setRecords] = useState<Records>();
  const [projectId, setProjectId] = useState("");
  const [mediaResult, setMediaResult] = useState<{ projectId: string; items: ManagedMedia[] }>();
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; error?: boolean }>();
  const [mediaUrl, setMediaUrl] = useState("");
  const project = records?.projects.find(item => item.id === projectId);

  useEffect(() => {
    const controller = new AbortController();
    void catalog<Records>("/api/admin/catalog", { signal: controller.signal }).then(setRecords).catch(error => {
      if (!controller.signal.aborted) setNotice({ message: error instanceof Error ? error.message : "Could not load the portfolio.", error: true });
    });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (!projectId || categoriesOnly) return;
    const controller = new AbortController();
    void catalog<ManagedMedia[]>("/api/admin/catalog?project=" + encodeURIComponent(projectId), { signal: controller.signal })
      .then(items => setMediaResult({ projectId, items })).catch(error => {
        if (!controller.signal.aborted) setNotice({ message: error instanceof Error ? error.message : "Could not load project media.", error: true });
      });
    return () => controller.abort();
  }, [categoriesOnly, projectId, revision]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form, (event.nativeEvent as SubmitEvent).submitter);
    const operation = String(fields.get("operation"));
    if ((operation.startsWith("delete-") || operation === "remove-cover") &&
        !window.confirm("Remove this record or asset?")) return;
    setNotice(undefined);
    setMediaUrl("");
    setBusy(true);
    try {
      const data = await catalog<unknown>("/api/admin/catalog", { method: "POST", body: fields });
      // Published project links can be used by Selected Work. Refresh open tabs
      // after the server has expired the project metadata tag.
      if (["create-project", "update-project", "publish-project", "unpublish-project", "delete-project"].includes(operation)) notifyVisualChange();
      if (operation.startsWith("sign-") && typeof data === "string") {
        setMediaUrl(data);
        setNotice({ message: "Preview is available for five minutes." });
        return;
      }
      if (operation === "create-project" && data && typeof data === "object" && "id" in data && typeof data.id === "string")
        setProjectId(data.id);
      if (operation === "delete-project") setProjectId("");
      const incomplete = data && typeof data === "object" && "cleanup" in data && data.cleanup &&
        typeof data.cleanup === "object" && "status" in data.cleanup && data.cleanup.status === "pending";
      setNotice({ message: incomplete ? "Saved. Storage cleanup is incomplete." : "Changes saved." });
      setRevision(value => value + 1);
    } catch (error) {
      setNotice({ message: error instanceof Error ? error.message : "The save could not be confirmed.", error: true });
    } finally {
      setBusy(false);
    }
  }

  return <>
    <PageHeading title={categoriesOnly ? "Categories" : "Projects and Media"}
      description={categoriesOnly ? "Organize portfolio projects. Assign a category in Projects and Media; reassign its projects before deleting it." : "Create a draft first, then select it to attach a cover and gallery files. Publication requires a cover with alt text. Homepage artwork is managed separately in Selected Work Media."} />
    {notice && <p className={styles.themeMessage} data-error={notice.error} role={notice.error ? "alert" : "status"}>{notice.message}</p>}
    {mediaUrl && <p className={styles.inlineNotice}><a href={mediaUrl} target="_blank" rel="noopener noreferrer">Open signed preview</a></p>}
    {!records && !notice?.error && <p className={styles.loading}>Loading portfolio...</p>}
    {records && categoriesOnly && <div className={layout.list}>
      {[undefined, ...records.categories].map(category => <form onSubmit={submit} key={(category?.id ?? "new") + revision} className={styles.panel}>
        <div className={styles.panelHead}><h2>{category?.name ?? "New category"}</h2></div>
        <fieldset className={layout.fields} disabled={busy}>
          {category && <input type="hidden" name="id" value={category.id} />}
          <Field label="Name"><input name="name" defaultValue={category?.name} required maxLength={120} /></Field>
          <Field label="Slug"><input name="slug" defaultValue={category?.slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={120} /></Field>
          <div className={layout.actions}><Operation value={category ? "update-category" : "create-category"}>{category ? "Save category" : "Create category"}</Operation>
            {category && <Operation value="delete-category">Delete category</Operation>}
          </div>
        </fieldset>
      </form>)}
    </div>}
    {records && !categoriesOnly && <div className={layout.list}>
      <div className={styles.panel}>
        <div className={styles.panelHead}><h2>Portfolio project</h2></div>
        <div className={layout.fields}><Field label="Choose a project">
          <select value={projectId} onChange={event => { setProjectId(event.target.value); setMediaUrl(""); }} disabled={busy}>
            <option value="">New project</option>
            {records.projects.map(item => <option key={item.id} value={item.id}>{item.title}{item.publishedAt ? " — Published" : " — Draft"}</option>)}
          </select>
        </Field></div>
        <form key={(project?.id ?? "new") + revision} onSubmit={submit}>
          <fieldset className={layout.fields} disabled={busy}>
            {project && <input type="hidden" name="id" value={project.id} />}
            <ProjectFields project={project} categories={records.categories} />
            <div className={layout.actions}><Operation value={project ? "update-project" : "create-project"}>{project ? "Save project" : "Create draft"}</Operation>
              {project && <>
                <Operation value={project.publishedAt ? "unpublish-project" : "publish-project"}>{project.publishedAt ? "Unpublish project" : "Publish project"}</Operation>
                <Operation value="delete-project">Delete project</Operation>
              </>}
            </div>
          </fieldset>
        </form>
      </div>
      {project && <>
        <form key={project.id + "-upload-" + revision} className={styles.panel} onSubmit={submit}>
          <div className={styles.panelHead}><h2>Project cover and media</h2></div>
          <fieldset className={layout.fields} disabled={busy}>
            <input type="hidden" name="projectId" value={project.id} />
            <Field label="File"><input name="file" type="file" accept="image/webp,image/jpeg,image/png,video/mp4" /></Field>
            <MediaFields />
            <div className={layout.actions}><Operation value="assign-cover">Set cover</Operation><Operation value="upload-image">Upload image</Operation>
              <Operation value="upload-video">Upload video</Operation>
              {project.coverPath && <><Operation value="sign-cover">Get cover preview</Operation><Operation value="remove-cover">Remove cover</Operation></>}
            </div>
          </fieldset>
        </form>
        {mediaResult?.projectId === project.id && mediaResult.items.map(item => <form key={item.id + revision} className={styles.panel} onSubmit={submit}>
          <div className={styles.panelHead}><h2>{item.caption || item.altText || (item.kind === "video" ? "Video" : "Image")}</h2></div>
          <fieldset className={layout.fields} disabled={busy}>
            <input type="hidden" name="projectId" value={project.id} /><input type="hidden" name="id" value={item.id} />
            <MediaFields media={item} />
            <Field label="Display order"><input name="sortOrder" type="number" min={0} defaultValue={item.sortOrder} required /></Field>
            <div className={layout.actions}><Operation value="update-media">Save metadata</Operation><Operation value="reorder-media">Save order</Operation>
              {item.storagePath && <Operation value="sign-media">Get media preview</Operation>}
              <Operation value="delete-media">Delete media</Operation>
            </div>
          </fieldset>
        </form>)}
      </>}
    </div>}
  </>;
}
