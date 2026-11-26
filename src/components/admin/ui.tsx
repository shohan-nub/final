"use client";

import Image from "next/image";
import { ArrowDown, ArrowUp, CheckCircle2, CircleAlert, Ellipsis, Film, ImageIcon, Search, X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Notice } from "./WorkspaceProvider";
import type { AdminMedia, Asset } from "./workspace";
import styles from "./admin.module.css";

export function PageHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className={styles.heading}><div><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

export function Empty({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className={styles.empty}><div className={styles.emptyIcon}><ImageIcon size={21} /></div><h3>{title}</h3><p>{description}</p>{action}</div>;
}

export function Status({ published }: { published: boolean }) {
  return <span className={`${styles.status} ${published ? styles.published : ""}`}><i />{published ? "Published" : "Draft"}</span>;
}

export function StatCard({ title, value, icon: Icon, tone }: { title: string; value: number; icon: LucideIcon; tone: string }) {
  return <div className={styles.stat}>
    <span>{title}</span><strong>{value}</strong>
    <div className={styles.statIcon} data-color={tone}><Icon size={19} strokeWidth={1.8} /></div>
  </div>;
}

export function DataTable({ type, children }: { type: "recent" | "projects" | "categories"; children: ReactNode }) {
  return <div className={styles.tableWrap}><table className={styles.table} data-table={type}>{children}</table></div>;
}

export function SearchInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <div className={styles.search}><Search size={17} aria-hidden /><input type="search" aria-label="Search projects"
    placeholder="Search projects…" value={value} onChange={event => onChange(event.target.value)} />
    {value && <button className={styles.iconButton} type="button" aria-label="Clear project search" onClick={() => onChange("")}><X size={15} /></button>}
  </div>;
}

export function Toast({ notice, dismiss }: { notice: Notice; dismiss: () => void }) {
  const Icon = notice.error ? CircleAlert : CheckCircle2;
  return <div className={styles.toast} data-error={!!notice.error}>
    <Icon size={19} aria-hidden /><span role={notice.error ? "alert" : "status"}>{notice.message}</span>
    <button className={styles.iconButton} aria-label="Dismiss notification" onClick={dismiss}><X size={16} /></button>
  </div>;
}

export function ActionMenu({ label, items }: { label: string; items: { label: string; run: () => void }[] }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const [expanded, setExpanded] = useState(false);

  function close() {
    if (menu.current?.matches(":popover-open")) menu.current.hidePopover();
    trigger.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!expanded) return;
    function dismiss(event: Event) {
      if (event.target instanceof Node && menu.current?.contains(event.target)) return;
      if (menu.current?.matches(":popover-open")) menu.current.hidePopover();
    }
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [expanded]);

  return <>
    <button ref={trigger} type="button" className={styles.iconButton} aria-label={label} aria-controls={menuId} aria-expanded={expanded}
      onClick={() => {
        const panel = menu.current;
        const button = trigger.current;
        if (!panel || !button) return;
        if (panel.matches(":popover-open")) { close(); return; }
        const rect = button.getBoundingClientRect();
        panel.style.left = Math.max(8, rect.right - 156) + "px";
        panel.style.top = (rect.bottom + 156 > window.innerHeight ? Math.max(8, rect.top - 136) : rect.bottom + 6) + "px";
        panel.showPopover();
        panel.querySelector("button")?.focus({ preventScroll: true });
      }}><Ellipsis size={19} /></button>
    <div ref={menu} id={menuId} className={styles.menuItems} popover="auto"
      onToggle={event => setExpanded(event.currentTarget.matches(":popover-open"))}
      onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); close(); } }}>
      {items.map(item => <button type="button" key={item.label} onClick={() => { close(); item.run(); }}>{item.label}</button>)}
    </div>
  </>;
}

export function Modal({ title, description, children, close, wide = false }: {
  title: string; description?: string; children: ReactNode; close: () => void; wide?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const descriptionId = useId();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);
  return (
    <dialog ref={dialog} className={`${styles.dialog} ${wide ? styles.dialogWide : ""}`} aria-label={title}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={event => { event.preventDefault(); event.stopPropagation(); close(); }}>
      <div className={styles.dialogHead}>
        <div><h2>{title}</h2>{description && <p id={descriptionId}>{description}</p>}</div>
        <button className={styles.iconButton} type="button" onClick={close} aria-label="Close dialog"><X size={19} /></button>
      </div>
      {children}
    </dialog>
  );
}

export function Confirm({ title, description, close, confirm }: {
  title: string; description: string; close: () => void; confirm: () => void;
}) {
  return <Modal title={title} description={description} close={close}>
    <div className={styles.dialogActions}><button className={styles.button} onClick={close}>Cancel</button>
      <button className={`${styles.button} ${styles.danger}`} onClick={confirm}>Delete from preview</button></div>
  </Modal>;
}

export function Field({ label, children, hint, wide = false }: {
  label: string; children: ReactNode; hint?: string; wide?: boolean;
}) {
  return <label className={`${styles.field} ${wide ? styles.full : ""}`}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function AssetPreview({ asset, alt = "", playback = false, fallbackUrl }: {
  asset: Asset | null; alt?: string; playback?: boolean; fallbackUrl?: string;
}) {
  const [localUrl, setLocalUrl] = useState<{ file: File; url: string }>();
  const [expired, setExpired] = useState<string>();
  const [failed, setFailed] = useState<string[]>([]);
  useEffect(() => {
    if (!asset?.file) return;
    const file = asset.file;
    const url = URL.createObjectURL(file);
    const frame = requestAnimationFrame(() => setLocalUrl({ file, url }));
    return () => { cancelAnimationFrame(frame); URL.revokeObjectURL(url); };
  }, [asset?.file]);
  useEffect(() => {
    if (!asset?.url || !asset.expiresAt) return;
    const url = asset.url;
    const timer = setTimeout(() => setExpired(url), Math.max(0, asset.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [asset?.url, asset?.expiresAt]);

  const requested = asset?.file ? localUrl?.file === asset.file ? localUrl?.url : undefined : asset?.url;
  const src = requested && (requested === expired || failed.includes(requested)) ? fallbackUrl : requested;
  if (!src || failed.includes(src) || (asset?.kind === "video" && !playback)) {
    return <span className={styles.assetPlaceholder} aria-hidden="true">{asset?.kind === "video" ? <Film size={22} /> : <ImageIcon size={20} />}</span>;
  }
  const markFailed = () => setFailed(previous => previous.includes(src) ? previous : [...previous, src]);
  if (asset?.kind === "video") return <video controls preload="metadata" src={src} aria-label={alt || asset.name} onError={markFailed} />;
  return <Image src={src} alt={alt} fill unoptimized sizes="(max-width: 600px) 95vw, 300px" onError={markFailed} />;
}

export function Reorder({ item, index, count, move }: {
  item: AdminMedia; index: number; count: number; move: (direction: number) => void;
}) {
  return <div className={styles.rowActions}>
    <button type="button" className={styles.iconButton} disabled={index === 0} onClick={() => move(-1)} aria-label={`Move ${item.asset.name} up`}><ArrowUp size={15} /></button>
    <button type="button" className={styles.iconButton} disabled={index === count - 1} onClick={() => move(1)} aria-label={`Move ${item.asset.name} down`}><ArrowDown size={15} /></button>
  </div>;
}

const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Dhaka" });
export const displayDate = (value: string | null) => value && Number.isFinite(Date.parse(value)) ? date.format(new Date(value)) : "—";
export const fileSize = (size?: number) => size === undefined ? "" : size < 1_000_000 ? `${Math.ceil(size / 1000)} KB` : `${(size / 1_000_000).toFixed(1)} MB`;
export const acceptAssets = "image/webp,image/jpeg,image/png,video/mp4";
