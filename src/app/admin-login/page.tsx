import LoginForm from "./LoginForm";
import { Sparkles } from "lucide-react";
import styles from "@/components/management/AdminPanel.module.css";
export const metadata = { title: "Admin login", robots: { index: false, follow: false } };
export default function AdminLogin() { return <main className={styles.login}><section className={styles.loginCard}><div className={styles.brand}><span className={styles.brandMark}><Sparkles size={23}/></span><span>SparkLab<small>STUDIO WORKSPACE</small></span></div><h1>Welcome back.</h1><p className={styles.loginIntro}>Sign in to your studio workspace.</p><LoginForm/><p className={styles.loginNote}>Private access. No public registration.</p></section></main>; }
