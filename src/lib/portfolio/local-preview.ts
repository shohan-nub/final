import "server-only";

export function localPreviewEnabled() {
  return process.env.NODE_ENV === "development" && process.env.SPARKLAB_LOCAL_THEME_PREVIEW === "1";
}

export function localPreviewRequestAllowed(request: Pick<Headers, "get">, requireOrigin = false) {
  if (!localPreviewEnabled()) return false;
  const host = request.get("host");
  const forwardedHost = request.get("x-forwarded-host");
  const client = request.get("x-forwarded-for");
  return !!host && /^127\.0\.0\.1:\d{1,5}$/.test(host) &&
    (!forwardedHost || forwardedHost === host) &&
    (!client || client === "127.0.0.1" || client === "::ffff:127.0.0.1") &&
    (!requireOrigin || request.get("origin") === "http://" + host);
}
