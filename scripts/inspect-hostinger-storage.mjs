// Standalone, read-only inspection. No packages, credentials or app imports required.
import { access, lstat, realpath, readdir, readFile, readlink, statfs } from 'node:fs/promises';
import { constants } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import path from 'node:path';

const canAccess = async (target, mode) => { try { await access(target, mode); return true; } catch { return false; } };
async function inspect(target) {
  try {
    const info = await lstat(target), canonical = await realpath(target), filesystem = await statfs(canonical);
    return { path: target, canonicalPath: canonical, directory: info.isDirectory(), symbolicLink: info.isSymbolicLink(), ownerUid: info.uid, ownerGid: info.gid, mode: (info.mode & 0o777).toString(8), readable: await canAccess(target, constants.R_OK), writableByInspectionProcess: await canAccess(target, constants.W_OK), searchable: await canAccess(target, constants.X_OK), filesystemType: '0x' + filesystem.type.toString(16), availableBytes: filesystem.bavail * filesystem.bsize, forbiddenDeploymentPath: canonical.split(path.sep).some(part => ['hbuilds','public_html'].includes(part.toLowerCase())) };
  } catch { return { path: target, accessible: false }; }
}
try {
  const cwd = await realpath(process.cwd()), home = await realpath(homedir());
  const paths = new Set([cwd, home]);
  for (const base of [home, path.dirname(cwd)]) {
    try { for (const entry of (await readdir(base, {withFileTypes:true})).filter(entry=>entry.isDirectory()&&!entry.name.startsWith('.')).sort((a,b)=>a.name.localeCompare(b.name)).slice(0,40)) paths.add(path.join(base,entry.name)); } catch { /* Report only accessible paths. */ }
  }
  const visibleNodeProcesses = [];
  if (process.platform === 'linux') {
    for (const entry of await readdir('/proc', {withFileTypes:true})) {
      if (!entry.isDirectory() || !/^\d+$/.test(entry.name) || Number(entry.name) === process.pid) continue;
      try {
        const base = '/proc/' + entry.name, name = (await readFile(base+'/comm','utf8')).trim();
        let executable = ''; try { executable = await readlink(base+'/exe'); } catch { /* May be restricted. */ }
        if (!/^node(js)?$/.test(path.basename(executable)) && !/^(node(js)?|next-server.*)$/.test(name)) continue;
        const status = await readFile(base+'/status','utf8'), uid = status.match(/^Uid:\s+(\d+)\s+(\d+)/m);
        const processCwd = await readlink(base+'/cwd');
        paths.add(processCwd);
        visibleNodeProcesses.push({name,executable,pid:Number(entry.name),realUid:uid?Number(uid[1]):null,effectiveUid:uid?Number(uid[2]):null,cwd:processCwd});
      } catch { /* Restricted processes are not inspected further. */ }
    }
  }
  for (const target of [cwd, ...visibleNodeProcesses.map(node=>node.cwd)]) {
    let current = path.resolve(target);
    while (current !== path.dirname(current)) { paths.add(current); if (current === home) break; current = path.dirname(current); }
  }
  console.log(JSON.stringify({ mode:'READ_ONLY_INSPECTION', platform:process.platform,nodeVersion:process.version,inspectionUser:userInfo().username,inspectionUid:process.getuid?.()??null,inspectionEffectiveUid:process.geteuid?.()??null,home,cwd,visibleNodeProcesses,directories:await Promise.all([...paths].map(inspect)),productionUploadsEnabled:false,persistenceVerified:false,note:'Access checks are not write tests or persistence proof. Inspection-terminal identity may differ from the running Node application. No production path has been selected.' },null,2));
} catch { console.error(JSON.stringify({success:false,code:'INSPECTION_FAILED',message:'Runtime or filesystem inspection was restricted. No secrets or raw system errors are printed.'})); process.exitCode=1; }
