import { Suspense, type ReactNode } from "react";
import { headers } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AdminError, requireAdmin } from "@/lib/backend/admin";
export const metadata = { title: "Administration", robots: { index: false, follow: false } };
async function AuthorizedAdmin({ children }: { children: ReactNode }) {
  await connection();
  try { await requireAdmin(new Request("http://admin.internal/", { headers: new Headers(await headers()) })); }
  catch (cause) {
    if (cause instanceof AdminError && cause.status === 401) redirect("/admin-login");
    return <main className="p-8"><h1>Administration unavailable</h1><p>The database connection could not be verified. Please try again.</p></main>;
  }
  return children;
}
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<main className="p-8">Checking administrator session…</main>}><AuthorizedAdmin>{children}</AuthorizedAdmin></Suspense>;
}
