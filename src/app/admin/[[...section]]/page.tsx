import { notFound } from "next/navigation";
import AdminPanel from "@/components/management/AdminPanel";
const modules = ["dashboard", "projects", "website-images", "account", "audit-logs"];
export default async function AdminPage({ params }: { params: Promise<{ section?: string[] }> }) {
  const segments = (await params).section ?? [];
  const section = segments[0] ?? "dashboard";
  if (segments.length > 1 || !modules.includes(section)) notFound();
  return <AdminPanel section={section} />;
}
