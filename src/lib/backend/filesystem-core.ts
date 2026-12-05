// Node-only filesystem primitives shared with the operational CLI. No credentials.
import { constants } from "node:fs";
import { mkdir, lstat, realpath, open, readFile, readdir, unlink, statfs, rmdir } from "node:fs/promises";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hostname, tmpdir } from "node:os";
import path from "node:path";
import { mediaSections } from "../media-sections.mjs";

export class StorageError extends Error { code: string; constructor(code: string) { super(code); this.code = code; } }
export type FilesystemConfig = { mode: "development" | "production"; root: string };
export function filesystemConfiguration(env: NodeJS.ProcessEnv = process.env): FilesystemConfig | null {
  const production = env.NODE_ENV === "production";
  const value = production ? env.MEDIA_STORAGE_DIR : (env.MEDIA_LOCAL_STORAGE_DIR?.trim() || path.resolve(process.cwd(), ".local-media"));
  if (!value || !path.isAbsolute(value) || /[\x00-\x1f\x7f]/.test(value)) return null;
  return { mode: production ? "production" : "development", root: path.resolve(value) };
}
const hash = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
const samePath = (a: string, b: string) => process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
const inside = (target: string, base: string) => { const relative = path.relative(base, target); return !relative || (!relative.startsWith(".." + path.sep) && relative !== ".." && !path.isAbsolute(relative)); };
const forbidden = (target: string) => target.split(/[\\/]/).some(part => ["hbuilds", "public_html", "nodejs", "public", ".next", "node_modules"].includes(part.toLowerCase()));

async function validateStorageLocation(config: FilesystemConfig) {
  if (!path.isAbsolute(config.root) || forbidden(config.root)) throw new StorageError("UNSAFE_STORAGE_PATH");
  if (config.mode === "production") {
    if (process.platform !== "linux" || !process.geteuid || process.geteuid() === 0) throw new StorageError("PRODUCTION_RUNTIME_UNVERIFIED");
    const appRoot = await realpath(process.cwd());
    if (inside(config.root, appRoot) || inside(appRoot, config.root) || [tmpdir(), "/tmp", "/var/tmp", "/run", "/dev", "/proc", "/sys"].some(base => inside(config.root, base))) throw new StorageError("NONPERSISTENT_STORAGE_PATH");
  }
}
export async function validateStorageRoot(config: FilesystemConfig) {
  await validateStorageLocation(config);
  const info = await lstat(config.root), root = await realpath(config.root);
  if (!info.isDirectory() || info.isSymbolicLink() || !samePath(root, config.root)) throw new StorageError("UNSAFE_STORAGE_PATH");
  if (config.mode === "production") {
    if (info.uid !== process.geteuid?.() || (info.mode & 0o077) !== 0) throw new StorageError("STORAGE_OWNER_OR_PERMISSIONS");
    const filesystem = await statfs(root);
    if ([0x01021994, 0x794c7630, 0x858458f6].includes(filesystem.type)) throw new StorageError("EPHEMERAL_FILESYSTEM");
  }
  return { root, uid: info.uid, device: String(info.dev), inode: String(info.ino) };
}
async function directory(target: string) {
  try { await mkdir(target, { mode: 0o700 }); await flushDirectory(path.dirname(target)); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
  const info = await lstat(target);
  if (!info.isDirectory() || info.isSymbolicLink() || (process.platform !== "win32" && (info.uid !== process.geteuid?.() || (info.mode & 0o077) !== 0))) throw new StorageError("UNSAFE_STORAGE_DIRECTORY");
}
async function readOwned(target: string) {
  const file = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try { const info = await file.stat(); if (!info.isFile() || info.nlink !== 1 || info.size > 64 * 1024 || (process.platform !== "win32" && (info.uid !== process.geteuid?.() || (info.mode & 0o077) !== 0))) throw new StorageError("UNSAFE_VERIFICATION_FILE"); return await file.readFile(); }
  finally { await file.close(); }
}
async function writeNew(target: string, bytes: Buffer | string) {
  const file = await open(target, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0), 0o600);
  try { await file.writeFile(bytes); await file.sync(); }
  catch (error) { await file.close(); await unlink(target).catch(() => {}); throw error; }
  await file.close();
}
async function flushDirectory(target: string) {
  if (process.platform === "win32") return;
  const file = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try { await file.sync(); } finally { await file.close(); }
}
export async function testStorageReadWrite(config: FilesystemConfig) {
  await validateStorageRoot(config);
  const base = path.join(config.root, ".verification"); await directory(base);
  const target = path.join(base, "check-" + randomUUID()), bytes = randomBytes(64); let created = false;
  try { await writeNew(target, bytes); created = true; if (!(await readOwned(target)).equals(bytes)) throw new StorageError("READ_WRITE_CHECK_FAILED"); }
  finally { if (created) await unlink(target); }
  await flushDirectory(base);
}
type Manifest = { version: 1; identity: Awaited<ReturnType<typeof validateStorageRoot>>; preparedAt: string; canaryHash: string };
type Observation = { instance: string; pid: number; startedAt: number; observedAt: number; startTicks: string; host: string; deployment: string; canaryHash: string; uid: number | null };
const instance = randomUUID();
async function loadManifest(config: FilesystemConfig) {
  const identity = await validateStorageRoot(config), base = path.join(config.root, ".verification");
  const info = await lstat(base); if (!info.isDirectory() || info.isSymbolicLink() || (process.platform !== "win32" && (info.uid !== process.geteuid?.() || (info.mode & 0o077) !== 0))) throw new StorageError("UNSAFE_VERIFICATION_DIRECTORY");
  const manifest = JSON.parse((await readOwned(path.join(base, "manifest.json"))).toString()) as Manifest;
  if (manifest.version !== 1 || JSON.stringify(identity) !== JSON.stringify(manifest.identity) || !/^[a-f0-9]{64}$/.test(manifest.canaryHash) || hash(await readOwned(path.join(base, "canary"))) !== manifest.canaryHash) throw new StorageError("PERSISTENCE_CANARY_MISMATCH");
  return { manifest, base };
}
async function sectionDirectories(config: FilesystemConfig) {
  const objects = path.join(config.root, "objects"); await directory(objects);
  for (const section of mediaSections) await directory(path.join(objects, section));
}
export async function prepareFilesystem(config: FilesystemConfig) {
  await validateStorageLocation(config);
  if (config.mode === "production" && !samePath(await realpath(path.dirname(config.root)), path.dirname(config.root))) throw new StorageError("UNSAFE_STORAGE_PARENT");
  // No production parent directories are guessed or recursively created.
  try { await mkdir(config.root, { mode: 0o700, recursive: config.mode === "development" }); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
  const identity = await validateStorageRoot(config), base = path.join(config.root, ".verification"); await directory(base);
  try { await readOwned(path.join(base, "manifest.json")); await loadManifest(config); await sectionDirectories(config); await testStorageReadWrite(config); return { alreadyPrepared: true }; }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  const bytes = randomBytes(64);
  // An existing canary is never replaced, even after an incomplete preparation.
  await writeNew(path.join(base, "canary"), bytes);
  const manifest: Manifest = { version: 1, identity, preparedAt: new Date().toISOString(), canaryHash: hash(bytes) };
  await writeNew(path.join(base, "manifest.json"), JSON.stringify(manifest)); await flushDirectory(base);
  await sectionDirectories(config); await testStorageReadWrite(config);
  return { alreadyPrepared: false };
}
async function ticks(pid: number) { const stat = await readFile(`/proc/${pid}/stat`, "utf8"); return stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19]; }
async function runtimeObservation(canaryHash: string): Promise<Observation> {
  const cwd = await realpath(process.cwd());
  const buildId = (await readFile(path.join(cwd, ".next", "BUILD_ID"), "utf8")).trim();
  if (!buildId || buildId.length > 256) throw new StorageError("DEPLOYMENT_ID_UNAVAILABLE");
  return { instance, pid: process.pid, startedAt: Date.now() - process.uptime() * 1000, observedAt: Date.now(), startTicks: await ticks(process.pid), host: hash(hostname()), deployment: hash(cwd + "\n" + buildId), canaryHash, uid: process.geteuid?.() ?? null };
}
async function stopped(observation: Observation) {
  try { return await ticks(observation.pid) !== observation.startTicks; }
  catch (error) { return (error as NodeJS.ErrnoException).code === "ENOENT"; }
}
async function observations(config: FilesystemConfig) {
  const { manifest, base } = await loadManifest(config), result: Observation[] = [];
  for (const name of (await readdir(base)).filter(name => /^runtime-[a-f0-9-]{36}\.json$/.test(name)).slice(-256)) {
    const row = JSON.parse((await readOwned(path.join(base, name))).toString()) as Observation;
    if (row.canaryHash === manifest.canaryHash && row.uid === process.geteuid?.() && row.host === hash(hostname()) && Number.isSafeInteger(row.pid) && /^\d+$/.test(row.startTicks) && /^[a-f0-9]{64}$/.test(row.deployment) && Number.isFinite(row.observedAt) && Number.isFinite(row.startedAt) && row.observedAt >= row.startedAt) result.push(row);
  }
  return { manifest, base, result };
}
export async function verifyPersistenceEvent(config: FilesystemConfig, event: "restart" | "redeploy") {
  if (config.mode !== "production") throw new StorageError("PRODUCTION_EVENT_REQUIRED");
  const { base, result } = await observations(config);
  for (const newer of [...result].sort((a,b)=>b.observedAt-a.observedAt)) for (const older of result) {
    if (newer.startedAt <= older.observedAt || newer.instance === older.instance || (event === "restart" ? newer.deployment !== older.deployment : newer.deployment === older.deployment) || !(await stopped(older))) continue;
    const evidence = { event, older: older.instance, newer: newer.instance, verifiedAt: new Date().toISOString() };
    const target = path.join(base, event + ".json");
    try { await writeNew(target, JSON.stringify(evidence)); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
    await flushDirectory(base); return { verified: true };
  }
  throw new StorageError("PERSISTENCE_EVENT_NOT_OBSERVED");
}
async function eventVerified(config: FilesystemConfig, event: "restart" | "redeploy") {
  try {
    const { base, result } = await observations(config), evidence = JSON.parse((await readOwned(path.join(base, event + ".json"))).toString());
    const older = result.find(row=>row.instance===evidence.older), newer = result.find(row=>row.instance===evidence.newer);
    return Boolean(evidence.event === event && older && newer && newer.startedAt > older.observedAt && (event === "restart" ? newer.deployment === older.deployment : newer.deployment !== older.deployment) && await stopped(older));
  } catch { return false; }
}
export async function checkFilesystem(config: FilesystemConfig, observeRuntime = false) {
  if (config.mode === "development") await prepareFilesystem(config);
  const { manifest, base } = await loadManifest(config);
  await testStorageReadWrite(config);
  if (config.mode === "production" && observeRuntime) {
    const observation = await runtimeObservation(manifest.canaryHash);
    try { await writeNew(path.join(base, `runtime-${instance}.json`), JSON.stringify(observation)); await flushDirectory(base); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
  }
  const restartVerified = config.mode === "production" && await eventVerified(config, "restart");
  const redeployVerified = config.mode === "production" && await eventVerified(config, "redeploy");
  return { ready: config.mode === "development" || (restartVerified && redeployVerified), readWriteVerified: true, restartVerified, redeployVerified };
}

const keyPattern = /^(?:portfolio-media|projects|about|services|seo-geo|portfolio)\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\/([a-zA-Z0-9_-]{1,70}\.(?:jpe?g|png|webp|gif|avif|mp4|webm))$/;
export function mediaKeyParts(key: string) { return keyPattern.exec(key); }
export function filesystemPublicUrl(key: string) { const parts = mediaKeyParts(key); if (!parts) throw new StorageError("INVALID_STORAGE_KEY"); return `/media/uploads/${parts[1]}/${parts[2]}`; }
async function objectDirectory(config: FilesystemConfig, key: string, create = false) {
  if (!mediaKeyParts(key)) throw new StorageError("INVALID_STORAGE_KEY");
  await validateStorageRoot(config);
  let current = config.root;
  for (const part of ["objects", ...key.split("/").slice(0,-1)]) {
    current = path.join(current, part);
    if (create) await directory(current);
    else { const info = await lstat(current); if (!info.isDirectory() || info.isSymbolicLink() || (process.platform !== "win32" && (info.uid !== process.geteuid?.() || (info.mode & 0o077) !== 0))) throw new StorageError("UNSAFE_STORAGE_DIRECTORY"); }
  }
  return current;
}
export async function openStoredFile(config: FilesystemConfig, key: string) {
  const base = await objectDirectory(config, key), target = path.join(base, key.split("/").at(-1)!);
  const file = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  const info = await file.stat();
  if (!info.isFile() || info.nlink !== 1 || (process.platform !== "win32" && (info.uid !== process.geteuid?.() || (info.mode & 0o077) !== 0))) { await file.close(); throw new StorageError("UNSAFE_MEDIA_FILE"); }
  return { file, info };
}
export function filesystemAdapter(config: FilesystemConfig) {
  return {
    publicUrl: filesystemPublicUrl,
    async put(key: string, body: Buffer, _mimeType: string, sha256: string) {
      if (hash(body) !== sha256) throw new StorageError("CHECKSUM_MISMATCH");
      const base = await objectDirectory(config, key, true), target = path.join(base, key.split("/").at(-1)!);
      await writeNew(target, body);
      try { await flushDirectory(base); } catch (error) { await unlink(target).catch(() => {}); throw error; }
    },
    async verify(key: string, expectedBytes: number, sha256: string) {
      const { file, info } = await openStoredFile(config, key);
      try { if (info.size !== expectedBytes || hash(await file.readFile()) !== sha256) throw new StorageError("FILE_VERIFICATION_FAILED"); }
      finally { await file.close(); }
    },
    async remove(key: string) {
      const base = await objectDirectory(config, key), { file } = await openStoredFile(config, key); await file.close();
      await unlink(path.join(base, key.split("/").at(-1)!)); await flushDirectory(base); await rmdir(base).catch(() => {});
    },
  };
}
