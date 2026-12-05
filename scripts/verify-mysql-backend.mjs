import assert from 'node:assert/strict';
import { loadEnvFile } from 'node:process';
import { randomUUID, createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import { getDatabaseConfig } from '../src/db/config.ts';
try { loadEnvFile('.env.local'); } catch(e) { if(e.code!=='ENOENT') throw Error('Environment load failed.'); }
let connection, transaction = false, stage = 'connect';
const report = { checkedAt: new Date().toISOString(), success: false, fixturePolicy: 'All test writes rolled back; no emails or uploads' };
try {
  const config = getDatabaseConfig();
  connection = await mysql.createConnection(config);
  const [[identity]] = await connection.query('SELECT DATABASE() AS db'); assert.equal(identity.db, config.database);
  const counts = async () => { const [[row]] = await connection.query('SELECT (SELECT COUNT(*) FROM admin_users) AS admins, (SELECT COUNT(*) FROM projects) AS projects, (SELECT COUNT(*) FROM media_assets) AS media, (SELECT COUNT(*) FROM contact_inquiries) AS inquiries'); return row; };
  const before = await counts(); stage = 'schema';
  const [tables] = await connection.execute('SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [config.database]);
  const expected = ['admin_users','admin_sessions','projects','media_assets','project_media','site_media_slots','contact_inquiries','audit_logs'];
  assert.ok(expected.every(n=>tables.some(t=>t.name===n)));assert.ok(!tables.some(t=>['project_categories','site_settings','themes'].includes(t.name)));
  await connection.beginTransaction();transaction=true;stage='fixture-inserts';
  const user=randomUUID(),project=randomUUID(),session=randomUUID();
  await connection.execute('INSERT INTO admin_users (id,email,password_hash,role) VALUES (?,?,?,?)',[user,`fixture-${user}@example.invalid`,'invalid-test-hash-not-login-capable','editor']);
  await connection.execute('INSERT INTO admin_sessions (id,user_id,token_hash,csrf_hash,expires_at) VALUES (?,?,?,?,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL 1 HOUR))',[session,user,createHash('sha256').update(randomUUID()).digest('hex'),createHash('sha256').update(randomUUID()).digest('hex')]);
  await connection.execute('INSERT INTO projects (id,public_key,slug,title,cover_alt) VALUES (?,?,?,?,?)',[project,'test-'+project,'test-'+project,'Rollback fixture','Test cover']);
  const [[draft]]=await connection.execute('SELECT live_url,github_url,is_published FROM projects WHERE id=?',[project]);
  stage='optional-urls';assert.equal(draft.live_url,null);assert.equal(draft.github_url,null);assert.equal(Number(draft.is_published),0);
  stage='published-cover-check';
  let checkRejected=false;
  try { await connection.execute('UPDATE projects SET is_published=true WHERE id=?',[project]); } catch(e) { report.coverConstraintErrorCode=e.code; checkRejected=['ER_CONSTRAINT_FAILED','ER_CHECK_CONSTRAINT_VIOLATED'].includes(e.code) || e.errno === 4025; }
  assert.equal(checkRejected,true,'Published project without a cover must be rejected');
  stage='foreign-key-check';let fkRejected=false;
  try { await connection.execute('INSERT INTO project_media (id,project_id,media_asset_id) VALUES (?,?,?)',[randomUUID(),project,randomUUID()]); } catch(e) { report.foreignKeyErrorCode=e.code;fkRejected=e.code==='ER_NO_REFERENCED_ROW_2' || e.errno===1452; }
  assert.equal(fkRejected,true,'Invalid media relationship must be rejected');
  await connection.rollback();transaction=false;
  stage='rollback-counts';assert.deepEqual(await counts(),before);
  Object.assign(report,{success:true,configuredDatabaseMatches:true,tablesVerified:8,optionalUrlsVerified:true,publishedCoverConstraintVerified:true,foreignKeyConstraintVerified:true,fixtureRollbackVerified:true,contentCounts:before});
  if(process.env.DB_VERIFY_REPORT) await writeFile(process.env.DB_VERIFY_REPORT,JSON.stringify(report,null,2),{flag:'wx'});
  console.log(JSON.stringify(report,null,2));
} catch(e) { console.error(JSON.stringify({success:false,stage,code:/^[A-Z0-9_]+$/.test(e.code??'')?e.code:'BACKEND_VERIFICATION_FAILED',coverConstraintErrorCode:report.coverConstraintErrorCode,foreignKeyErrorCode:report.foreignKeyErrorCode}));process.exitCode=1; }
finally { if(transaction) await connection?.rollback();await connection?.end(); }
