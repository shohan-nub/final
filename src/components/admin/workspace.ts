import type { CategoryInput, ManagedProject } from "@/lib/portfolio/management-types";
import { readPublicApi } from "@/lib/portfolio/public-client";
import type { Project, ProjectCategory, SiteSettings } from "@/lib/portfolio/types";
import { defaultColors } from "./themes";

export type Asset = { name: string; kind: "image" | "video"; size?: number; file?: File; url?: string; expiresAt?: number };
export type AdminProject = Omit<ManagedProject, "coverPath"> & { cover: Asset | null; updatedAt: string | null };
export type AdminMedia = { id: string; projectId: string; asset: Asset; altText: string; caption: string; order: number };
export type Workspace = { projects: AdminProject[]; categories: ProjectCategory[]; media: AdminMedia[]; settings: SiteSettings; source: "sample" | "public" };
type Snapshot = { workspace: Workspace; revision: number };

export class PreviewConflict extends Error {}

const artwork = (file: string): Asset => ({ name: file, kind: "image", url: "/creative-portfolio-gallery/" + file });
const sampleCategories = [
  { id: "brand", slug: "brand-identity", name: "Brand Identity" },
  { id: "product", slug: "digital-product", name: "Digital Product" },
  { id: "web", slug: "web-design", name: "Web Design" },
  { id: "logo", slug: "logo-design", name: "Logo Design" },
];

const sampleProjects = [
  { title: "Soltek Identity", slug: "soltek-identity", categoryId: "brand", file: "soltek-identity.webp", live: true, description: "A visual identity for an energy brand built around clarity and motion." },
  { title: "Nexr Product Design", slug: "nexr-identity", categoryId: "product", file: "nexr-identity.webp", live: true, description: "A connected wearable product and its companion experience." },
  { title: "ILUF Website", slug: "iluf-website", categoryId: "web", file: "iluf-website.webp", live: true, description: "A digital home for an architecture studio with a highly visual portfolio." },
  { title: "Rivora Wordmark", slug: "rivora-logo", categoryId: "logo", file: "rivora-logo.webp", live: false, description: "An expressive symbol and wordmark for a new brand." },
  { title: "Sentra Mobile", slug: "sentra-identity", categoryId: "product", file: "sentra-identity.webp", live: true, description: "Mobile screens, product artwork, and visual direction for Sentra." },
  { title: "AirFi Identity", slug: "airfi-identity", categoryId: "brand", file: "airfi-identity.webp", live: false, description: "A distinctive color system and brand toolkit for AirFi." },
];

export const sample: Workspace = {
  source: "sample",
  categories: sampleCategories,
  projects: sampleProjects.map(({ file, live, ...project }, index) => {
    const updatedAt = new Date(Date.UTC(2026, 10, 20 - index * 2)).toISOString();
    return {
      ...project, id: project.slug, cover: artwork(file), coverAlt: project.title + " cover",
      technologies: [], liveUrl: null, githubUrl: null, sortOrder: (index + 1) * 10,
      publishedAt: live ? updatedAt : null, updatedAt,
    };
  }),
  media: [
    { id: "soltek-logo", projectId: "soltek-identity", asset: artwork("soltek-logo.webp"), altText: "Soltek logo", caption: "Logo study", order: 10 },
    { id: "nexr-art", projectId: "nexr-identity", asset: artwork("nexr-identity.webp"), altText: "Nexr product artwork", caption: "Product overview", order: 10 },
    { id: "airfi-logo", projectId: "airfi-identity", asset: artwork("airfi-logo.webp"), altText: "AirFi wordmark", caption: "", order: 10 },
    { id: "studio-reel", projectId: "sentra-identity", asset: { name: "studio-showreel.mp4", kind: "video", url: "/card5.mp4" }, altText: "", caption: "Studio reel", order: 10 },
  ],
  settings: { ...defaultColors, publicEmail: "heysparklab@gmail.com" },
};

export const blankProject: AdminProject = {
  id: "", title: "", slug: "", description: "", categoryId: null, technologies: [], liveUrl: "",
  githubUrl: "", cover: null, coverAlt: "", publishedAt: null, updatedAt: null, sortOrder: 0,
};

export const slugify = (input: string) => input.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const isSlug = (value: string) => value.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);

function projectUrl(value: string | null, github = false) {
  const text = value?.trim();
  if (!text) return null;
  const url = URL.canParse(text) ? new URL(text) : null;
  if (text.length > 2048 || !/^https:\/\//i.test(text) || !url || url.protocol !== "https:" || url.username || url.password
      || (github && url.host !== "github.com")) {
    throw new Error(github ? "Enter an HTTPS URL on github.com." : "Enter an HTTPS live URL.");
  }
  return url.href;
}

function previewEmail(email: string | null) {
  const value = email?.trim();
  if (!value) return null;
  const [local, domain, extra] = value.split("@");
  if (value.length > 254 || local.length > 64 || extra !== undefined || !domain
      || !/^[\w!#$%&'*+/=?^`{|}~-]+(?:\.[\w!#$%&'*+/=?^`{|}~-]+)*$/i.test(local)
      || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(domain)) {
    throw new Error("Enter a valid public email address, such as hello@example.com.");
  }
  return value;
}

export function assetFromFile(file: File): Asset {
  if (!["image/webp", "image/jpeg", "image/png", "video/mp4"].includes(file.type)) {
    throw new Error("Choose a WebP, JPEG, PNG, or MP4 file.");
  }
  const video = file.type === "video/mp4";
  if (!file.size || file.size > (video ? 40_000_000 : 2_000_000)) {
    throw new Error(video ? "Choose an MP4 up to 40 MB." : "Choose an image up to 2 MB.");
  }
  return { kind: video ? "video" : "image", name: file.name, size: file.size, file };
}

function publicCover(project: Project, expiresAt: number): Asset | null {
  return project.cover?.url
    ? { name: project.slug + " cover", kind: "image", url: project.cover.url, expiresAt }
    : null;
}

export async function loadPublicPreview(signal: AbortSignal): Promise<Workspace> {
  const expiresAt = Date.now() + 300_000;
  const [projects, categories, settings] = await Promise.allSettled([
    readPublicApi<Project[]>("/api/projects", signal),
    readPublicApi<ProjectCategory[]>("/api/categories", signal),
    readPublicApi<SiteSettings>("/api/settings", signal),
  ]);
  const palette = settings.status === "fulfilled" ? settings.value : sample.settings;
  if (projects.status !== "fulfilled") return { ...sample, settings: palette };
  const projectCategories = [...new Map(projects.value.flatMap(project =>
    project.category ? [[project.category.id, project.category] as const] : [])).values()];
  return {
    source: "public", categories: categories.status === "fulfilled" ? categories.value : projectCategories, settings: palette, media: [],
    projects: projects.value.map(project => ({
      ...blankProject, ...project,
      categoryId: project.category?.id ?? null, coverAlt: project.cover?.altText ?? "",
      cover: publicCover(project, expiresAt),
    })),
  };
}

export async function refreshPreviewCovers(data: Workspace, signal: AbortSignal): Promise<Workspace> {
  if (data.source !== "public" || !data.projects.some(project => project.cover?.expiresAt)) return data;
  const expiresAt = Date.now() + 300_000;
  const published = await readPublicApi<Project[]>("/api/projects", signal);
  const covers = new Map(published.map(project => [project.id, publicCover(project, expiresAt)]));
  return { ...data, projects: data.projects.map(project => project.cover?.expiresAt
    ? { ...project, cover: covers.get(project.id) ?? project.cover }
    : project) };
}

type Change = { data: Workspace; message: string };
export type Action =
  | { type: "project"; project: AdminProject; media: AdminMedia[] }
  | { type: "publication"; id: string }
  | { type: "deleteProject"; id: string }
  | { type: "category"; id?: string; values: CategoryInput }
  | { type: "deleteCategory"; id: string }
  | { type: "media"; media: AdminMedia[] }
  | { type: "deleteMedia"; id: string }
  | { type: "email"; email: string | null };

// Preview commands correspond to future protected service calls.
export function applyPreviewAction(data: Workspace, action: Action): Change {
  switch (action.type) {
    case "project": {
      const { id, categoryId, sortOrder, liveUrl, githubUrl } = action.project;
      const title = action.project.title.trim();
      const slug = action.project.slug;
      if (!title || title.length > 160 || !isSlug(slug)) throw new Error("Enter a title and a lowercase, hyphenated slug.");
      if (id && !data.projects.some(project => project.id === id)) throw new Error("The project could not be found.");
      if (data.projects.some(project => project.slug === slug && project.id !== id)) throw new Error("That project slug is already in use.");
      if (categoryId && !data.categories.some(category => category.id === categoryId)) throw new Error("Choose a current project category.");
      if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 2_147_483_647) throw new Error("Enter a valid display order from 0 to 2,147,483,647.");
      if (action.project.publishedAt) requireCover(action.project);
      const project = {
        ...action.project, id: id || crypto.randomUUID(), title, slug, liveUrl: projectUrl(liveUrl),
        githubUrl: projectUrl(githubUrl, true), updatedAt: new Date().toISOString(),
      };
      const projects = action.project.id ? data.projects.map(item => item.id === project.id ? project : item) : [...data.projects, project];
      const media = [...data.media.filter(item => item.projectId !== project.id), ...action.media.map(item => ({ ...item, projectId: project.id }))];
      return { data: { ...data, projects, media }, message: "Project saved" };
    }
    case "publication": {
      const current = data.projects.find(project => project.id === action.id);
      if (!current) throw new Error("The project could not be found.");
      if (!current.publishedAt) requireCover(current);
      const now = new Date().toISOString();
      const projects = data.projects.map(project => project.id === action.id ? { ...project, updatedAt: now, publishedAt: project.publishedAt ? null : now } : project);
      return { data: { ...data, projects }, message: current.publishedAt ? "Project moved to drafts" : "Project marked published" };
    }
    case "deleteProject":
      return { data: { ...data, projects: data.projects.filter(item => item.id !== action.id), media: data.media.filter(item => item.projectId !== action.id) }, message: "Project removed" };
    case "category": {
      const name = action.values.name.trim();
      const slug = action.values.slug;
      if (!name || name.length > 120 || !isSlug(slug)) throw new Error("Enter a name and a lowercase, hyphenated slug.");
      if (action.id && !data.categories.some(item => item.id === action.id)) throw new Error("The category could not be found.");
      if (data.categories.some(item => item.id !== action.id && (item.slug === slug || item.name.toLowerCase() === name.toLowerCase()))) {
        throw new Error("That category name or slug is already in use.");
      }
      const category = { id: action.id || crypto.randomUUID(), name, slug };
      const categories = action.id ? data.categories.map(item => item.id === action.id ? category : item) : [...data.categories, category];
      return { data: { ...data, categories }, message: "Category saved" };
    }
    case "deleteCategory":
      if (data.projects.some(project => project.categoryId === action.id)) throw new Error("Move the assigned projects before removing this category.");
      return { data: { ...data, categories: data.categories.filter(item => item.id !== action.id) }, message: "Category removed" };
    case "media": {
      if (!action.media.length || action.media.some(item => !data.projects.some(project => project.id === item.projectId))) {
        throw new Error("Assign each file to a current project.");
      }
      const ids = new Set(action.media.map(item => item.id));
      return { data: { ...data, media: [...data.media.filter(item => !ids.has(item.id)), ...action.media] }, message: "Media saved" };
    }
    case "deleteMedia":
      return { data: { ...data, media: data.media.filter(item => item.id !== action.id) }, message: "Media removed" };
    case "email":
      return { data: { ...data, settings: { ...data.settings, publicEmail: previewEmail(action.email) } }, message: "Settings saved" };
  }
}

function requireCover(project: AdminProject) {
  if (project.cover?.kind !== "image" || !project.coverAlt?.trim()) throw new Error("Add a cover image and alt text before publishing in the preview.");
}

function openPreview() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("sparklab-admin-preview", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("workspace");
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Another tab is blocking browser storage."));
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function readPreview() {
  const db = await openPreview();
  try {
    return await new Promise<Snapshot | undefined>((resolve, reject) => {
      const request = db.transaction("workspace").objectStore("workspace").get("current");
      request.onsuccess = () => {
        const saved: Workspace | Snapshot | undefined = request.result;
        resolve(saved && ("workspace" in saved ? saved : { workspace: saved, revision: 0 }));
      };
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

export async function savePreview(data: Workspace, revision: number) {
  const db = await openPreview();
  try {
    return await new Promise<number>((resolve, reject) => {
      const transaction = db.transaction("workspace", "readwrite");
      const store = transaction.objectStore("workspace");
      let conflict = false;
      transaction.oncomplete = () => resolve(revision + 1);
      transaction.onabort = () => reject(conflict ? new PreviewConflict() : transaction.error);
      const projects = data.projects.map(project => project.cover?.expiresAt
        ? { ...project, cover: { ...project.cover, url: undefined } }
        : project);
      const request = store.get("current");
      request.onsuccess = () => {
        if ((request.result?.revision ?? 0) !== revision) {
          conflict = true;
          transaction.abort();
          return;
        }
        store.put({ workspace: { ...data, projects }, revision: revision + 1 }, "current");
      };
    });
  } finally { db.close(); }
}
