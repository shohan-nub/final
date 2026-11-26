"use client";

import { useActionState } from "react";
import { signIn } from "./actions";
import styles from "@/components/admin/admin.module.css";

export default function LoginForm() {
  const [error, action, pending] = useActionState(signIn, "");
  return <form action={action}>
    <div className={styles.dialogBody}>
      <label className={styles.field}>Email<input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
      <label className={styles.field}>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </div>
    <div className={styles.panelActions}>
      <button type="submit" className={styles.button + " " + styles.primary} disabled={pending}>{pending ? "Signing in..." : "Sign in"}</button>
    </div>
  </form>;
}
