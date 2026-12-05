import { loadEnvFile } from 'node:process';
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { getDatabaseConfig } from '../src/db/config.ts';
import mysql from 'mysql2/promise';

try { loadEnvFile('.env.local'); } catch (error) { if (error.code !== 'ENOENT') throw Error('Environment file could not be loaded.'); }
const report={checkedAt:new Date().toISOString(),credentialsExposed:false,mode:'Read-only connectivity and schema metadata check'};
let connection;
try {
  const config=getDatabaseConfig();
  report.configurationPresent=true;
  report.targetFingerprint=createHash('sha256').update(config.database).digest('hex');
  connection=await mysql.createConnection(config);
  const [identity]=await connection.query('SELECT DATABASE() AS selected_database, VERSION() AS server_version');
  report.configuredDatabaseMatches=identity[0].selected_database===config.database;
  if(!report.configuredDatabaseMatches)throw Object.assign(Error(),{code:'TARGET_MISMATCH'});
  const [tls]=await connection.query("SHOW STATUS LIKE 'Ssl_cipher'");
  report.tlsEncrypted=Boolean(tls[0]?.Value);
  if(!report.tlsEncrypted)throw Object.assign(Error(),{code:'TLS_REQUIRED'});
  const version=String(identity[0].server_version);
  report.serverFamily=version.includes('MariaDB')?'MariaDB':'MySQL';
  report.serverVersion=version;
  const [tables]=await connection.execute('SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME',[config.database]);
  report.existingTableCount=tables.length;
  report.requestedTablesAlreadyPresent=tables.map(r=>r.TABLE_NAME).filter(n=>['admin_users','admin_sessions','projects','media_assets','project_media','site_media_slots','contact_inquiries','audit_logs'].includes(n));
  report.connected=true;
}catch(error){report.connected=false;report.errorCode=typeof error?.code==='string'&&/^[A-Z0-9_]+$/.test(error.code)?error.code:'CONNECTION_FAILED';report.sqlState=typeof error?.sqlState==='string'&&/^[A-Z0-9]+$/.test(error.sqlState)?error.sqlState:undefined;process.exitCode=1;}
finally {await connection?.end().catch(()=>{});}
if(process.env.DB_CHECK_REPORT)await writeFile(process.env.DB_CHECK_REPORT,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(report,null,2));
