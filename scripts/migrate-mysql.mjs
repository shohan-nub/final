import { loadEnvFile } from 'node:process';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import mysql from 'mysql2/promise';
import { drizzle } from 'drizzle-orm/mysql2';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { getDatabaseConfig } from '../src/db/config.ts';

try { loadEnvFile('.env.local'); } catch (e) { if (e.code !== 'ENOENT') throw new Error('Environment load failed.'); }
const expected = ['admin_users', 'admin_sessions', 'projects', 'media_assets', 'project_media', 'site_media_slots', 'contact_inquiries', 'audit_logs'].sort();
let connection;
try {
  const journal = JSON.parse(await readFile('drizzle/meta/_journal.json', 'utf8'));
  if (journal.entries.length !== 1 || journal.entries[0].tag !== '0000_portfolio_backend') throw Object.assign(new Error(), { code: 'MIGRATION_REVIEW_REQUIRED' });
  const sql = await readFile('drizzle/0000_portfolio_backend.sql', 'utf8');
  const statements = sql.split('--> statement-breakpoint').map(s => s.trim()).filter(Boolean);
  const created = [...sql.matchAll(/CREATE TABLE `([^`]+)`/g)].map(m => m[1]).sort();
  if (JSON.stringify(created) !== JSON.stringify(expected) || statements.some(s => !/^(CREATE TABLE|CREATE INDEX|ALTER TABLE `[^`]+` ADD CONSTRAINT)/.test(s)) || /\b(DROP|TRUNCATE|RENAME|DATABASE|USE)\b/i.test(sql)) throw Object.assign(new Error(), { code: 'UNREVIEWED_MIGRATION' });
  const config = getDatabaseConfig();
  connection = await mysql.createConnection(config);
  const [[target]] = await connection.query('SELECT DATABASE() AS db');
  if (target.db !== config.database) throw Object.assign(new Error(), { code: 'TARGET_MISMATCH' });
  const [cipher] = await connection.query("SHOW STATUS LIKE 'Ssl_cipher'");
  if (!cipher[0]?.Value) throw Object.assign(new Error(), { code: 'TLS_REQUIRED' });
  const [before] = await connection.execute('SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [config.database]);
  if (before.some(t => ![...expected, '__drizzle_migrations'].includes(t.name))) throw Object.assign(new Error(), { code: 'UNEXPECTED_TABLES' });
  // MySQL/MariaDB DDL is not transactional. Generated SQL is additive only.
  await migrate(drizzle({ client: connection }), { migrationsFolder: './drizzle' });
  const [tables] = await connection.execute('SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [config.database]);
  const [urls] = await connection.execute("SELECT COLUMN_NAME AS name, IS_NULLABLE AS nullable FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'projects' AND COLUMN_NAME IN ('live_url', 'github_url')", [config.database]);
  const [fk] = await connection.execute("SELECT COUNT(*) AS count FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_TYPE = 'FOREIGN KEY'", [config.database]);
  if (!expected.every(name => tables.some(t => t.name === name)) || urls.length !== 2 || urls.some(c => c.nullable !== 'YES')) throw Object.assign(new Error(), { code: 'VERIFICATION_FAILED' });
  const report = { checkedAt: new Date().toISOString(), success: true, configuredDatabaseMatches: true, tlsEncrypted: true, targetFingerprint: createHash('sha256').update(config.database).digest('hex'), migrationSha256: createHash('sha256').update(sql).digest('hex'), tables: tables.map(t => t.name).sort(), optionalProjectUrls: true, foreignKeys: Number(fk[0].count) };
  if (process.env.DB_MIGRATION_REPORT) await writeFile(process.env.DB_MIGRATION_REPORT, JSON.stringify(report, null, 2), { flag: 'wx' });
  console.log(JSON.stringify(report, null, 2));
} catch (e) {
  console.error(JSON.stringify({ success: false, code: /^[A-Z0-9_]+$/.test(e.code ?? '') ? e.code : 'MIGRATION_FAILED', note: 'No credential-bearing error details emitted. DDL may have partially applied; inspect before retry.' }));
  process.exitCode = 1;
} finally { await connection?.end(); }
