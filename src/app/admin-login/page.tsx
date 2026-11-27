import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { isAdminAccessEnabled } from "@/lib/admin-access";
import Image from "next/image";
import { brandLogo } from "@/app/components/brand";
import LoginForm from "./LoginForm";
import styles from "./login.module.css";

export const metadata: Metadata = { title: "SparkLab Admin Sign In", robots: { index: false, follow: false } };

async function LoginWhenEnabled() {
  await connection();
  if (!isAdminAccessEnabled()) notFound();
  return <main className={styles.login}>
    <div className={styles.panel}>
      <div className={styles.logo}><Image {...brandLogo} alt="SparkLab" sizes="160px" priority /></div>
      <div className={styles.panelHead}><p>SPARKLAB ADMIN</p><h1>Welcome back.</h1><span>Sign in to manage your workspace.</span></div>
      <LoginForm />
    </div>
  </main>;
}

export default function Page() {
  return <Suspense fallback={null}><LoginWhenEnabled /></Suspense>;
}
