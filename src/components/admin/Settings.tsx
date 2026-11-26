"use client";

import Link from "next/link";
import { ArrowUpRight, Mail, Palette } from "lucide-react";
import { useState } from "react";
import { usePublicSiteSettings } from "@/app/components/PublicSiteSettings";
import { useWorkspace } from "./WorkspaceProvider";
import { Field, PageHeading } from "./ui";
import styles from "./admin.module.css";
import { defaultColors } from "./themes";

export default function Settings() {
  const { data, commit } = useWorkspace();
  const palette = usePublicSiteSettings() ?? defaultColors;
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState("");
  const email = draft ?? data.settings.publicEmail ?? "";
  return <>
    <PageHeading title="Settings" description="Manage the contact information shown on the public website." />
    <div className={styles.settingsGrid}>
      <section className={styles.panel} aria-labelledby="public-contact">
        <div className={styles.panelHead}><div><h2 id="public-contact">Public contact</h2><p>The email address displayed in the website footer.</p></div><span className={styles.categoryIcon}><Mail size={19} /></span></div>
        <form onSubmit={event => { event.preventDefault(); if (commit({ type: "email", email }, setError)) { setDraft(undefined); setError(""); } }}>
          <div className={styles.dialogBody}>
            <Field label="Public email" hint="Leave empty to hide the link. Inquiry form delivery uses its own configuration.">
              <input type="email" maxLength={254} placeholder="hello@example.com" value={email} aria-invalid={!!error}
                onChange={event => { setDraft(event.target.value); setError(""); }} />
            </Field>
            {error && <p className={styles.error} role="alert">{error}</p>}
          </div>
          <div className={styles.panelActions}><button type="submit" className={styles.button + " " + styles.primary} disabled={email === (data.settings.publicEmail ?? "")}>Save settings</button></div>
        </form>
      </section>
      <section className={styles.panel} aria-labelledby="appearance-shortcut">
        <div className={styles.panelHead}><div><h2 id="appearance-shortcut">Website appearance</h2><p>Presets and brand colors.</p></div><span className={styles.categoryIcon}><Palette size={19} /></span></div>
        <div className={styles.dialogBody}>
          <div className={styles.settingsSwatches} aria-hidden="true">{[palette.primaryColor, palette.secondaryColor, palette.accentColor, palette.surfaceColor].map((color, index) => <span key={index} style={{ backgroundColor: color }} />)}</div>
          <Link className={styles.textLink} href="/admin/appearance">Customize appearance <ArrowUpRight size={16} /></Link>
        </div>
      </section>
    </div>
  </>;
}
