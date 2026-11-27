"use server";

import { notFound, redirect } from "next/navigation";
import { adminUnavailableMessage, isAdminAccessEnabled } from "@/lib/admin-access";
import { createRequestClient, getAdminSession } from "@/lib/supabase/session";

export async function signIn(_previous: string, form: FormData) {
  if (!isAdminAccessEnabled()) return adminUnavailableMessage;
  const email = form.get("email");
  const password = form.get("password");
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password ||
      email.length > 254 || password.length > 4096) return "Enter your email and password.";

  try {
    const client = await createRequestClient();
    const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.session || !data.user || data.user.is_anonymous) {
      return "Sign-in failed. Check your email and password.";
    }
  } catch {
    return "Sign-in is temporarily unavailable.";
  }
  redirect("/admin");
}

export async function signOut() {
  if (!isAdminAccessEnabled()) notFound();
  const session = await getAdminSession();
  if (session) {
    const { error } = await session.client.auth.signOut({ scope: "local" });
    if (error) redirect("/admin?logout=failed");
  }
  redirect("/admin-login");
}
