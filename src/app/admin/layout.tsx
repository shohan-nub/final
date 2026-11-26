import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import AdminShell from "@/components/admin/AdminShell";
import { requireAdminPage } from "@/lib/supabase/session";
import VisualAssetsProvider from "../components/VisualAssets";

export const metadata: Metadata = {
  title: "SparkLab Admin",
  robots: { index: false, follow: false },
};

async function VerifiedAdmin({ children }: { children: ReactNode }) {
  await requireAdminPage();
  return <AdminShell><VisualAssetsProvider>{children}</VisualAssetsProvider></AdminShell>;
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={null}><VerifiedAdmin>{children}</VerifiedAdmin></Suspense>;
}
