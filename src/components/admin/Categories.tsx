"use client";

import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { useState } from "react";
import type { ProjectCategory } from "@/lib/portfolio/types";
import { useWorkspace } from "./WorkspaceProvider";
import { Confirm, DataTable, Empty, Field, Modal, PageHeading } from "./ui";
import { slugify } from "./workspace";
import styles from "./admin.module.css";

function CategoryEditor({ category, close }: { category: ProjectCategory; close: () => void }) {
  const { commit } = useWorkspace();
  const [error, setError] = useState("");
  const [name, setName] = useState(category.name);
  const [slug, setSlug] = useState(category.slug);
  const [manual, setManual] = useState(!!category.id);
  return <Modal title={category.id ? "Edit category" : "Add category"} close={close}>
    <form onSubmit={event => { event.preventDefault(); if (commit({ type: "category", id: category.id || undefined, values: { name, slug } }, setError)) close(); }}>
      <div className={styles.dialogBody}>
        <div className={styles.formGrid}>
          <Field label="Category name" wide><input required maxLength={120} value={name} onChange={event => { setName(event.target.value); if (!manual) setSlug(slugify(event.target.value)); }} /></Field>
          <Field label="Slug" wide><input required maxLength={120} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={slug} onChange={event => { setSlug(event.target.value); setManual(true); }} /></Field>
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>
      <div className={styles.dialogActions}><button type="button" className={styles.button} onClick={close}>Cancel</button><button type="submit" className={`${styles.button} ${styles.primary}`}>Save category</button></div>
    </form>
  </Modal>;
}

export default function Categories() {
  const { data, commit } = useWorkspace();
  const [editor, setEditor] = useState<ProjectCategory>();
  const [remove, setRemove] = useState<ProjectCategory>();
  const add = <button type="button" className={`${styles.button} ${styles.primary}`} onClick={() => setEditor({ id: "", name: "", slug: "" })}><Plus size={17} /> Add category</button>;
  return <>
    <PageHeading title="Categories" description="Group related projects so visitors can explore your work." action={add} />
    <section className={styles.panel} aria-label="Category list">
      <div className={styles.panelHead}><div><h2>Project categories</h2><p>Move assigned projects before removing a category.</p></div><span className={styles.count}>{data.categories.length} categories</span></div>
      {data.categories.length ? <DataTable type="categories">
        <thead><tr><th scope="col">Name</th><th scope="col">Slug</th><th scope="col">Projects</th><th scope="col" aria-label="Actions" /></tr></thead>
        <tbody>{data.categories.map(category => {
          const count = data.projects.filter(project => project.categoryId === category.id).length;
          return <tr key={category.id}>
            <td><span className={styles.projectCell}><span className={styles.categoryIcon}><Tags size={17} /></span><strong>{category.name}</strong></span></td>
            <td>{category.slug}</td><td>{count}</td>
            <td><div className={styles.rowActions}>
              <button type="button" className={styles.iconButton} aria-label={`Edit ${category.name}`} onClick={() => setEditor(category)}><Pencil size={16} /></button>
              <button type="button" className={styles.iconButton} disabled={count > 0} title={count ? "Reassign projects before deleting" : undefined} aria-label={`Delete ${category.name}`} onClick={() => setRemove(category)}><Trash2 size={16} /></button>
            </div></td>
          </tr>;
        })}</tbody>
      </DataTable> : <Empty title="No categories yet" description="Create a category to organize your projects." action={add} />}
    </section>
    {editor && <CategoryEditor key={editor.id || "new"} category={editor} close={() => setEditor(undefined)} />}
    {remove && <Confirm title="Delete category?" description={`${remove.name} will be removed from this browser preview.`} close={() => setRemove(undefined)}
      confirm={() => { if (commit({ type: "deleteCategory", id: remove.id })) setRemove(undefined); }} />}
  </>;
}
