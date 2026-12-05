"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import styles from "@/components/management/AdminPanel.module.css";
import { ArrowUpRight } from "lucide-react";
export default function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = event.currentTarget, data = new FormData(form);
    try {
      const response = await fetch("/api/admin/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: data.get("email"), password: data.get("password") }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "Login failed.");
      form.reset(); router.replace("/admin"); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Login failed."); } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className={styles.loginForm}>
    <label className={styles.field}><span>Email</span><input type="email" name="email" autoComplete="username" placeholder="you@studio.com" required maxLength={254} /></label>
    <label className={styles.field}><span>Password</span><input type="password" name="password" autoComplete="current-password" placeholder="Your password" required maxLength={128} /></label>
    <button className={styles.primary} disabled={busy}>{busy ? "Logging in…" : "Log in"}<ArrowUpRight size={17}/></button>
    {error && <p className={`${styles.notice} ${styles.error}`} role="alert">{error}</p>}
  </form>;
}
