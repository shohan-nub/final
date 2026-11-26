"use client";

import Link from "next/link";
import { Film, FolderOpen, Images, Layers3, Palette } from "lucide-react";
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

export default function Overview() {
  return <>
    <PageHeading title="Overview" description="Manage the visuals and theme of the existing SparkLab website." />
    <div className={styles.welcome}>
      <div><h2>Website visuals</h2>
        <p>Choose an existing asset to preview a replacement.</p>
        <Link className={`${styles.button} ${styles.primary}`} href="/admin/projects"><FolderOpen size={17} /> Open Selected Work</Link>
      </div>
      <div className={styles.heroArt} aria-hidden="true"><i /><i /><span><Layers3 size={48} strokeWidth={1.2} /></span></div>
    </div>
    <div className={styles.stats}>
      {sections.map(({ href, ...stat }) => <Link key={href} href={href}><StatCard {...stat} /></Link>)}
    </div>
  </>;
}
