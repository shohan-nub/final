"use client";

import Link from "next/link";
import { ArrowUpRight, Film, FolderOpen, Images, Layers, Layers3, Palette, Tags } from "lucide-react";
import { visualSlots } from "@/lib/portfolio/visual-slots";
import { themes } from "./themes";
import { PageHeading, StatCard } from "./ui";
import styles from "./admin.module.css";

const sections = [
  { href: "/admin/projects", title: "Selected Work Media", icon: FolderOpen, tone: "blue", value: visualSlots.filter(slot => slot.section === "work").length },
  { href: "/admin/media", title: "Videos", icon: Film, tone: "green", value: visualSlots.filter(slot => slot.section === "video").length },
  { href: "/admin/cards", title: "SEO/GEO Images", icon: Images, tone: "gold", value: visualSlots.filter(slot => slot.section === "seo").length },
  { href: "/admin/booking", title: "Meeting Booking / CTA Media", icon: Images, tone: "blue", value: visualSlots.filter(slot => slot.section === "booking").length },
  { href: "/admin/appearance", title: "Theme presets", icon: Palette, tone: "violet", value: themes.length },
];

const tools = [
  { href: "/admin/catalog", title: "Projects and Media", label: "Portfolio records", icon: FolderOpen, description: "Create drafts, assign categories, attach covers and gallery files, and manage publication." },
  { href: "/admin/categories", title: "Categories", label: "Portfolio organization", icon: Tags, description: "Create and edit the categories assigned to portfolio projects." },
  { href: "/admin/projects", title: "Selected Work Media", label: "Website visuals", icon: Images, description: "Replace artwork in the existing homepage gallery. These are fixed website slots." },
  { href: "/admin/media", title: "Videos", label: "Website visuals", icon: Film, description: "Manage the website’s showreel and service overview video slots." },
  { href: "/admin/cards", title: "SEO/GEO Images", label: "Website visuals", icon: Images, description: "Preview and replace images in the SEO and GEO showcase." },
  { href: "/admin/booking", title: "Booking / CTA Media", label: "Website visuals", icon: Images, description: "Update the portrait used in the meeting booking section." },
  { href: "/admin/process-cards", title: "Process Cards", label: "Website styling", icon: Layers, description: "Adjust the existing process card colors and preview the result." },
  { href: "/admin/appearance", title: "Appearance & Settings", label: "Website styling", icon: Palette, description: "Choose a theme, edit website colors, and manage the public contact email. Site Settings opens this same page." },
];

export default function Overview() {
  return <>
    <PageHeading title="Overview" description="Your SparkLab website, organized in one workspace." />
    <div className={styles.welcome}>
      <div><span className={styles.eyebrow}>SPARKLAB ADMIN</span><h2>Make your next update.</h2>
        <p>Manage portfolio records, refresh website visuals, or refine your theme.</p>
        <Link className={`${styles.button} ${styles.primary}`} href="/admin/projects"><FolderOpen size={17} /> Open Selected Work</Link>
      </div>
      <div className={styles.heroArt} aria-hidden="true"><i /><i /><span><Layers3 size={48} strokeWidth={1.2} /></span></div>
    </div>
    <div className={styles.sectionHeading}><h2>Workspace at a glance</h2><p>Configured website slots and available presets — not published project or upload counts.</p></div>
    <div className={styles.stats}>
      {sections.map(({ href, ...stat }) => <Link key={href} href={href}><StatCard {...stat} /></Link>)}
    </div>
    <div className={styles.sectionHeading}><h2>Manage your website</h2><p>Portfolio records and fixed website visuals have separate editors.</p></div>
    <div className={styles.managementGrid}>
      {tools.map(({ href, title, label, icon: Icon, description }) => <Link href={href} key={href} className={styles.managementCard}>
        <span className={styles.managementIcon}><Icon size={21} strokeWidth={1.7} /></span>
        <ArrowUpRight className={styles.cardArrow} size={18} aria-hidden="true" />
        <small>{label}</small><h3>{title}</h3><p>{description}</p><span className={styles.cardAction}>Open section <span aria-hidden="true">→</span></span>
      </Link>)}
    </div>
  </>;
}
