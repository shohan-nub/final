import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createCookieClient } from "./session-client";

export async function createRequestClient() {
  // Supabase initializes time-sensitive Auth state; never run it during prerender.
  await connection();
  const store = await cookies();
  return createCookieClient({
    getAll: () => store.getAll(),
    setAll: (values) => {
      try {
        for (const { name, value, options } of values) store.set(name, value, options);
      } catch {
        // The Admin proxy writes refreshed cookies for read-only Server Components.
      }
    },
  });
}

export const getAdminSession = cache(async () => {
  try {
    const client = await createRequestClient();
    // Verify the user with Auth and exclude anonymous sign-in accounts.
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user || user.is_anonymous) return null;
    return { client, user };
  } catch {
    return null;
  }
});

export async function requireAdminPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin-login");
  return session;
}
