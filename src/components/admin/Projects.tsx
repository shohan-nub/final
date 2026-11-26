"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { useState } from "react";
import ProjectEditor from "./ProjectEditor";
import { useWorkspace } from "./WorkspaceProvider";
import { blankProject, type AdminProject } from "./workspace";
import { ActionMenu, AssetPreview, Confirm, DataTable, Empty, PageHeading, SearchInput, Status } from "./ui";
import styles from "./admin.module.css";

export default function Projects() {
  const { data, commit } = useWorkspace();
  const router = useRouter();
  const params = useSearchParams();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [editor, setEditor] = useState<AdminProject>();
  const [remove, setRemove] = useState<AdminProject>();
  const requested = params.has("new") ? blankProject : data.projects.find(project => project.id === params.get("edit"));
  const current = editor ?? requested;
  const activeCategory = data.categories.some(item => item.id === category) ? category : "";
  const visible = [...data.projects].filter(project =>
    (!activeCategory || project.categoryId === activeCategory)
    && (!status || (status === "published") === !!project.publishedAt)
    && `${project.title} ${project.slug}`.toLowerCase().includes(search.trim().toLowerCase())
  ).sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title));

  function closeEditor() {
    setEditor(undefined);
    if (params.has("new") || params.has("edit")) router.replace("/admin/projects", { scroll: false });
  }

  const add = <button type="button" className={`${styles.button} ${styles.primary}`} onClick={() => setEditor(blankProject)}><Plus size={17} /> Add project</button>;
  return <>
    <PageHeading title="Projects" description="Create, organize, and preview your portfolio projects." action={add} />
    {!current && params.has("edit") && <div className={styles.inlineNotice} role="status">
      This project isn’t in your browser preview. <button type="button" className={styles.textLink} onClick={closeEditor}>Dismiss</button>
    </div>}
    <section className={styles.panel} aria-label="Project list">
      <div className={styles.toolbar}>
        <SearchInput value={search} onChange={setSearch} />
        <select aria-label="Filter by category" value={activeCategory} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{data.categories.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select>
        <select aria-label="Filter by status" value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option></select>
      </div>
      {visible.length ? <DataTable type="projects">
        <thead><tr><th scope="col">Project</th><th scope="col">Category</th><th scope="col">Status</th><th scope="col">Order</th><th scope="col" aria-label="Actions" /></tr></thead>
        <tbody>{visible.map(project => <tr key={project.id}>
          <td><button type="button" className={styles.projectCell} onClick={() => setEditor(project)}><span className={styles.thumbnail}><AssetPreview asset={project.cover} /></span><span><strong>{project.title}</strong><small>{project.slug}</small></span></button></td>
          <td>{data.categories.find(item => item.id === project.categoryId)?.name ?? "—"}</td>
          <td><Status published={!!project.publishedAt} /></td><td>{project.sortOrder}</td>
          <td className={styles.actionCell}>
            <ActionMenu label={`Actions for ${project.title}`} items={[
              { label: "Edit project", run: () => setEditor(project) },
              { label: project.publishedAt ? "Unpublish" : "Publish", run: () => commit({ type: "publication", id: project.id }) },
              { label: "Delete…", run: () => setRemove(project) },
            ]} />
          </td>
        </tr>)}</tbody>
      </DataTable> : <Empty title={data.projects.length ? "No matching projects" : "No projects yet"} description={data.projects.length ? "Try another search or clear the filters." : "Add a project to start building your portfolio preview."}
        action={data.projects.length ? <button type="button" className={styles.button} onClick={() => { setSearch(""); setCategory(""); setStatus(""); }}>Clear filters</button> : add} />}
      <div className={styles.tableFooter}>{visible.length} of {data.projects.length} projects</div>
    </section>
    {current && <ProjectEditor key={current.id || "new"} project={current} close={closeEditor} />}
    {remove && <Confirm title="Delete project?" description={`${remove.title} and its gallery items will be removed from this browser preview.`}
      close={() => setRemove(undefined)} confirm={() => { if (commit({ type: "deleteProject", id: remove.id })) setRemove(undefined); }} />}
  </>;
}
