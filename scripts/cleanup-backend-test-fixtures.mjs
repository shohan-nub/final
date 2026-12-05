import {loadEnvFile} from 'node:process';
import {readFile} from 'node:fs/promises';
import {resolve,sep,dirname} from 'node:path';
import mysql from 'mysql2/promise';
import {getDatabaseConfig} from '../src/db/config.ts';
loadEnvFile('.env.local');
let connection;
try{
 const file=resolve(process.argv[2]||'');const audit=resolve('project-removal-audit');
 if(!file.startsWith(audit+sep)||!/^fixture-cleanup-[a-f0-9-]+\.json$/.test(file.split(sep).at(-1)))throw Error();
 const {ids,prefix,runId}=JSON.parse(await readFile(file,'utf8'));
 if(!/^audit-[a-f0-9-]{36}$/.test(prefix)||Object.values(ids).some(id=>!(/^[a-f0-9-]{36}$/).test(id)))throw Error();
 connection=await mysql.createConnection(getDatabaseConfig());
 const [users]=await connection.execute('SELECT email FROM admin_users WHERE id IN (?,?,?)',[ids.owner,ids.editor,ids.locked]);
 if(users.some(u=>!u.email.startsWith(prefix+'-')||!u.email.endsWith('@example.invalid')))throw Error();
 const [media]=await connection.execute('SELECT storage_key FROM media_assets WHERE id IN (?,?)',[ids.privateMedia,ids.publicMedia]);
 if(media.some(m=>!m.storage_key.startsWith(prefix)))throw Error();
 try{const s=JSON.parse(await readFile(resolve(dirname(file),'slot-cleanup-'+runId+'.json'),'utf8'));await connection.execute('UPDATE site_media_slots SET media_asset_id=?,is_active=?,version=?,updated_by=?,updated_at=? WHERE slot_key=? AND version=?',[s.media_asset_id,s.is_active,s.version,s.updated_by,s.updated_at,s.slot_key,s.version+1]);}catch(e){if(e.code!=='ENOENT')throw e;}
 await connection.beginTransaction();
 await connection.execute('DELETE FROM contact_inquiries WHERE email=?',[prefix+'@example.invalid']);
 await connection.execute('DELETE FROM projects WHERE public_key LIKE ?',[prefix+'%']);
 await connection.execute('DELETE FROM media_assets WHERE id IN (?,?)',[ids.privateMedia,ids.publicMedia]);
 await connection.execute('DELETE FROM audit_logs WHERE actor_id IN (?,?,?)',[ids.owner,ids.editor,ids.locked]);
 await connection.execute('DELETE FROM admin_users WHERE id IN (?,?,?)',[ids.owner,ids.editor,ids.locked]);
 await connection.commit();console.log(JSON.stringify({success:true,temporaryFixturesRemoved:true,filesDeleted:false}));
}catch(e){await connection?.rollback().catch(()=>{});console.error(JSON.stringify({success:false,code:/^[A-Z0-9_]+$/.test(e.code??'')?e.code:'CLEANUP_REFUSED'}));process.exitCode=1;}
finally{await connection?.end().catch(()=>{});}
