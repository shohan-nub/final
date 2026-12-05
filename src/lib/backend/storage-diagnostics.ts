import "server-only";
import { lstat, realpath } from "node:fs/promises";
import { adminFailure, adminResponse, AdminError, readAdminJson, requireAdmin } from "./admin";
import { checkFilesystem, filesystemConfiguration, prepareFilesystem, StorageError, type FilesystemConfig } from "./filesystem-core";

export async function inspectApplicationStorage(config: FilesystemConfig | null) {
  const runtime = { context: "APPLICATION_PROCESS", pid: process.pid, uid: process.getuid?.() ?? null, effectiveUid: process.geteuid?.() ?? null, gid: process.getgid?.() ?? null, nodeVersion: process.version, executable: process.execPath, platform: process.platform, cwd: await realpath(process.cwd()) };
  if (!config) return { runtime, storage: { configured: false } };
  try {
    const info = await lstat(config.root), canonicalPath = await realpath(config.root);
    return { runtime, storage: { configured: true, mode: config.mode, directory: config.root, exists: true, canonicalPath, directoryType: info.isDirectory(), symbolicLink: info.isSymbolicLink(), ownerUid: info.uid, permissions: (info.mode & 0o777).toString(8), ownedByApplication: process.geteuid ? info.uid === process.geteuid() : null } };
  } catch (error) { return { runtime, storage: { configured: true, mode: config.mode, directory: config.root, exists: (error as NodeJS.ErrnoException).code === "ENOENT" ? false : null, inspectionCode: "DIRECTORY_UNAVAILABLE" } }; }
}

const defaults = { requireAdmin, readAdminJson, configuration: filesystemConfiguration, inspect: inspectApplicationStorage, prepare: prepareFilesystem, check: checkFilesystem };
export async function storageDiagnostics(request: Request, probe: boolean, deps = defaults) {
  try {
    const user = await deps.requireAdmin(request, probe);
    if (user.role !== "owner") throw new AdminError(403, "Owner access required.");
    const config = deps.configuration();
    if (!probe) return adminResponse({ ...await deps.inspect(config), probePerformed: false, persistenceChecked: false });
    const body = await deps.readAdminJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== 1 || (body as Record<string, unknown>).operation !== "probe") throw new AdminError(400, "Send only the probe operation.");
    if (!config) throw new StorageError("STORAGE_PATH_NOT_CONFIGURED");
    // Runs as this real web application's effective UID, never as the SSH CLI user.
    await deps.prepare(config);
    const readiness = await deps.check(config, true);
    return adminResponse({ ...await deps.inspect(config), probePerformed: true, writeReadDeleteVerified: readiness.readWriteVerified, restartVerified: readiness.restartVerified, redeployVerified: readiness.redeployVerified, productionUploadsEnabled: config.mode === "production" && readiness.ready });
  } catch (cause) {
    if (cause instanceof StorageError) return Response.json({ success: false, error: { code: cause.code, message: "Filesystem verification did not complete. No production readiness is claimed." }, data: { probePerformed: false, writeReadDeleteVerified: false, productionUploadsEnabled: false } }, { status: 409, headers: { "Cache-Control": "no-store" } });
    return adminFailure(cause);
  }
}
