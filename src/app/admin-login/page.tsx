import type { Metadata } from "next";
import LoginForm from "./LoginForm";
import styles from "@/components/admin/admin.module.css";

export const metadata: Metadata = { title: "SparkLab Admin Sign In", robots: { index: false, follow: false } };

export default function Page() {
  return <main className={styles.login}>
    <div className={styles.panel}>
      <div className={styles.panelHead}><h1>Sign in to SparkLab Admin</h1></div>
      <LoginForm />
    </div>
  </main>;
}
