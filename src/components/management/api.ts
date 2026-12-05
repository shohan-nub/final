export async function adminApi<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (method !== "GET") {
    const session = await adminApi<{ csrfToken: string }>("auth/session");
    headers["X-CSRF-Token"] = session.csrfToken;
    if (body !== undefined) headers["Content-Type"] = "application/json";
  }
  const response = await fetch("/api/admin/" + path, { method, headers, credentials: "same-origin", cache: "no-store", ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  const payload = await response.json();
  if (response.status === 401) { window.location.reload(); throw new Error("Please log in again."); }
  if (!response.ok || !payload.success) throw new Error(payload.error?.message ?? "Request failed.");
  return payload.data as T;
}
