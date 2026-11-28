"use client";

import Link from "next/link";
import { signOut } from "@/app/admin-login/actions";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Film, Layers, FolderOpen, Images, LayoutGrid, Menu, Palette, Tags, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import styles from "./admin.module.css";

const nav = [
  { href: "/admin", name: "Overview", icon: LayoutGrid },
  { href: "/admin/catalog", name: "Projects and Media", icon: FolderOpen },
  { href: "/admin/categories", name: "Categories", icon: Tags },
  { href: "/admin/projects", name: "Selected Work Media", icon: FolderOpen },
  { href: "/admin/media", name: "Videos", icon: Film },
  { href: "/admin/cards", name: "SEO/GEO Images", icon: Images },
  { href: "/admin/booking", name: "Meeting Booking / CTA Media", icon: Images },
  { href: "/admin/process-cards", name: "Process Cards", icon: Layers },
  { href: "/admin/appearance", name: "Appearance", icon: Palette },
];

function AdminSidebar({ active, drawer, close, buttonRef }: {
  active: string; drawer: boolean; close: (returnFocus?: boolean) => void; buttonRef: RefObject<HTMLButtonElement | null>;
}) {
  return <aside className={styles.sidebar} data-open={drawer} id="admin-navigation" aria-label="Workspace sidebar">
    <div className={styles.sidebarHead}>
      <Link href="/admin" className={styles.brand} onClick={() => close(false)}>
        <span className={styles.brandIcon} aria-hidden="true"><Sparkles size={22} strokeWidth={1.8} /></span>
        <span><strong>SparkLab</strong><small>Content workspace</small></span>
      </Link>
      <button ref={buttonRef} type="button" className={styles.iconButton + " " + styles.drawerClose} aria-label="Close navigation" onClick={() => close()}><X size={19} /></button>
    </div>
    <nav aria-label="Admin navigation">
      {nav.map(({ href, name, icon: Icon }, index) => <div key={href}>
        {[0, 1, 3, 8].includes(index) && <p className={styles.navGroup}>{index === 0 ? "Workspace" : index === 1 ? "Portfolio" : index === 3 ? "Website visuals" : "Settings"}</p>}
        <Link href={href} aria-current={active === href ? "page" : undefined} onClick={() => close(false)}>
        <Icon size={18} strokeWidth={1.8} /><span>{name}</span>
      </Link></div>)}
    </nav>
    <div className={styles.previewMode}>
      <span className={styles.avatar} aria-hidden="true">SL</span>
      <div><strong>Studio workspace</strong><span>Visual assets</span></div>
    </div>
  </aside>;
}

function AdminTopbar({ page, drawer, open, trigger }: {
  page: string; drawer: boolean; open: () => void; trigger: RefObject<HTMLButtonElement | null>;
}) {
  return <header className={styles.topbar}>
    <button ref={trigger} className={styles.iconButton + " " + styles.mobileMenu} type="button" aria-label="Open navigation"
      aria-expanded={drawer} aria-controls="admin-navigation" onClick={open}><Menu size={21} /></button>
    <div className={styles.breadcrumb}><span>Workspace</span><span aria-hidden="true">/</span><strong>{page}</strong></div>
    <form action={signOut}><button type="submit" className={styles.button}>Sign out</button></form>
    <Link href="/" className={styles.siteLink}>View website <ArrowUpRight size={15} /></Link>
  </header>;
}

export default function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const active = nav.find(item => item.href === pathname) ?? nav[0];
  const [drawer, setDrawer] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!drawer) return;
    const desktop = window.matchMedia("(min-width: 821px)");
    const closeOnDesktop = () => { if (desktop.matches) setDrawer(false); };
    desktop.addEventListener("change", closeOnDesktop);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focus = requestAnimationFrame(() => closeButton.current?.focus({ preventScroll: true }));
    return () => {
      cancelAnimationFrame(focus);
      document.body.style.overflow = overflow;
      desktop.removeEventListener("change", closeOnDesktop);
    };
  }, [drawer]);

  function closeDrawer(returnFocus = true) {
    if (!drawer) return;
    setDrawer(false);
    if (returnFocus) requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }

  return <div className={styles.shell} onKeyDown={event => { if (event.key === "Escape" && drawer) closeDrawer(); }}>
    <a className={styles.skip} href="#admin-content">Skip to content</a>
    {drawer && <div className={styles.scrim} aria-hidden onClick={() => closeDrawer()} />}
    <AdminSidebar active={active.href} drawer={drawer} close={closeDrawer} buttonRef={closeButton} />
    <div className={styles.workspace} inert={drawer}>
      <AdminTopbar page={active.name} drawer={drawer} open={() => setDrawer(true)} trigger={trigger} />
      <main className={styles.content} id="admin-content" tabIndex={-1}>
        {children}
      </main>
    </div>
  </div>;
}

