"use client";

import { usePublicEmail } from "./PublicSiteSettings";
import styles from "./HomeFooter.module.css";

export default function FooterEmail() {
  const email = usePublicEmail();
  if (!email) return null;

  return (
    <a className={styles.email} href={`mailto:${encodeURIComponent(email).replace("%40", "@")}`}>
      <span>Email SparkLab</span>
      <strong>{email}</strong>
      <span className={styles.emailArrow} aria-hidden="true">↗</span>
    </a>
  );
}
