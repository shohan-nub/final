import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { isAdminAccessEnabled } from "@/lib/admin-access";
import LoginForm from "./LoginForm";
import styles from "@/components/admin/admin.module.css";

export const metadata: Metadata = { title: "SparkLab Admin Sign In", robots: { index: false, follow: false } };

async function LoginWhenEnabled() {
  await connection();
  if (!isAdminAccessEnabled()) notFound();
  return <main className={styles.login}>
    <div className={styles.panel}>
      <div className={styles.panelHead}><h1>Sign in to SparkLab Admin</h1></div>
      <LoginForm />
    </div>
  </main>;
}

export default function Page() {
  return <Suspense fallback={null}><LoginWhenEnabled /></Suspense>;
}
