import { loadEnvFile } from 'node:process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import mysql from 'mysql2/promise';
import { drizzle } from 'drizzle-orm/mysql2';
import { getDatabaseConfig } from '../src/db/config.ts';
import { hashPassword } from '../src/db/passwords.ts';
import { adminUsers, auditLogs } from '../src/db/schema.ts';
import { createInterface } from 'node:readline/promises';
import { hiddenInput } from './hidden-input.mjs';

const failure = code => Object.assign(new Error(), { code });
const messages = {
  INTERACTIVE_TERMINAL_REQUIRED: 'Run this command in a real terminal, or use --check for read-only diagnostics.',
  ENVIRONMENT_LOAD_FAILED: 'The project-root .env.local file could not be loaded. No values were printed.',
  DATABASE_CONFIGURATION_INVALID: 'Check DB_HOST, DB_PORT, DB_USER, DB_PASSWORD and DB_NAME; no values were printed.',
  TARGET_MISMATCH: 'The selected database does not match DB_NAME. Provisioning was stopped.',
  ADMIN_ALREADY_EXISTS: 'An administrator already exists. No duplicate account was created.',
  INVALID_OR_MISMATCHED_INPUT: 'Enter a valid email and matching 12–128 character passwords.',
  PROVISIONING_CANCELLED: 'Provisioning was cancelled. No account was created.',
  OWNER_LOCK_UNAVAILABLE: 'The provisioning lock is busy. Another provisioning command may be running.',
  DB_CONNECTION_CLOSED: 'The database connection closed or expired. Retry; credential entry now occurs without an open database connection.',
  ETIMEDOUT: 'Database connection timed out. Check network access and the Hostinger IP allowlist.',
  ECONNREFUSED: 'Database connection was refused. Check server availability and connection configuration.',
  ER_ACCESS_DENIED_ERROR: 'Database authentication or permissions were denied. Check the server-side configuration.',
  ER_BAD_FIELD_ERROR: 'A required database column is missing. Run --check; no schema changes were made.',
  ER_NO_SUCH_TABLE: 'A required table is missing. Run --check; no schema changes were made.',
  ER_DUP_ENTRY: 'A unique record already exists. Run --check before retrying.',
  SCHEMA_MISMATCH: 'Required administrator/session/audit columns are missing. No schema changes were made.',
  COMMIT_NOT_CONFIRMED: 'The commit result is uncertain. Run --check before retrying; do not assume no account exists.',
  INVALID_ARGUMENT: 'Only --check is supported; credentials must be entered interactively.',
};

export function sanitizedFailure(error, stage) {
  let code; const seen = new Set();
  for (let cause = error; cause && !seen.has(cause) && seen.size < 8; cause = cause.cause) {
    seen.add(cause);
    if (!code && /^[A-Z0-9_]{1,64}$/.test(cause.code ?? '')) code = cause.code;
    // Inspect only to classify; never emit a driver's raw message or SQL/params.
    if (/closed state|connection.*closed/i.test(String(cause.message ?? ''))) code = 'DB_CONNECTION_CLOSED';
  }
  if (stage === 'commit') code = 'COMMIT_NOT_CONFIRMED';
  return { success: false, code: code ?? 'BOOTSTRAP_FAILED', stage, message: messages[code] ?? 'Provisioning failed at the reported stage. Run --check for safe diagnostics; no raw error or secret values were printed.' };
}

async function askEmail() {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try { return await prompt.question('Owner email: '); } finally { prompt.close(); }
}

// Injectable I/O permits failure-path tests without creating database records.
export async function runBootstrap(options = {}) {
  const io = {
    checkOnly: false, isTTY: process.stdin.isTTY,
    loadEnvironment: () => loadEnvFile(fileURLToPath(new URL('../.env.local', import.meta.url))),
    configure: getDatabaseConfig, connect: config => mysql.createConnection(config),
    database: connection => drizzle({ client: connection }),
    askEmail, askPassword: hiddenInput, hash: hashPassword,
    ...options,
  };
  let connection, locked = false, stage = 'environment';
  try {
    try { io.loadEnvironment(); } catch { throw failure('ENVIRONMENT_LOAD_FAILED'); }
    stage = 'configuration';
    let config; try { config = io.configure(); } catch { throw failure('DATABASE_CONFIGURATION_INVALID'); }
    if (!io.checkOnly && !io.isTTY) throw failure('INTERACTIVE_TERMINAL_REQUIRED');
    stage = 'preflight-connect'; connection = await io.connect(config);
    stage = 'preflight';
    const [[identity]] = await connection.query('SELECT DATABASE() AS db, @@session.wait_timeout AS wait_timeout');
    if (identity.db !== config.database) throw failure('TARGET_MISMATCH');
    const [[existing]] = await connection.query("SELECT COUNT(*) AS count, SUM(role = 'owner') AS owners FROM admin_users");
    if (io.checkOnly) {
      const [columns] = await connection.query('SHOW COLUMNS FROM admin_users');
      const [sessions] = await connection.query('SHOW COLUMNS FROM admin_sessions');
      const [audit] = await connection.query('SHOW COLUMNS FROM audit_logs');
      const matches = (rows, names) => names.every(name => rows.some(row => row.Field === name));
      const schemaMatches = matches(columns, ['id','email','password_hash','role','is_active','failed_login_count','locked_until','last_login_at','created_at','updated_at'])
        && matches(sessions, ['id','user_id','token_hash','csrf_hash','user_agent_hash','expires_at','revoked_at','created_at'])
        && matches(audit, ['id','actor_id','action','entity_type','entity_id','details','created_at']);
      if (!schemaMatches) throw failure('SCHEMA_MISMATCH');
      return { success: true, readOnly: true, targetMatches: true, schemaMatches, adminCount: Number(existing.count), ownerCount: Number(existing.owners ?? 0), waitTimeoutSeconds: Number(identity.wait_timeout), readyForProvisioning: Number(existing.count) === 0 };
    }
    if (Number(existing.count)) throw failure('ADMIN_ALREADY_EXISTS');
    // Hostinger kills idle connections after 20 seconds. Human input must not
    // hold a connection, transaction or advisory lock open.
    await connection.end(); connection = undefined;
    stage = 'email-input'; const email = (await io.askEmail()).trim().toLowerCase();
    stage = 'password-input'; const password = await io.askPassword('Password (12–128 characters): ');
    stage = 'password-confirmation'; const confirmation = await io.askPassword('Confirm password: ');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || password.length < 12 || password.length > 128 || password !== confirmation) throw failure('INVALID_OR_MISMATCHED_INPUT');
    stage = 'password-hashing'; const passwordHash = await io.hash(password);
    stage = 'provisioning-connect'; connection = await io.connect(config);
    stage = 'target-verification';
    const [[target]] = await connection.query('SELECT DATABASE() AS db');
    if (target.db !== config.database) throw failure('TARGET_MISMATCH');
    stage = 'provisioning-lock';
    const [[lock]] = await connection.query("SELECT GET_LOCK('portfolio_initial_owner', 10) AS acquired");
    if (Number(lock.acquired) !== 1) throw failure('OWNER_LOCK_UNAVAILABLE');
    locked = true;
    await io.database(connection).transaction(async tx => {
      stage = 'owner-recheck';
      const users = await tx.select({ id: adminUsers.id }).from(adminUsers).limit(1);
      if (users.length) throw failure('ADMIN_ALREADY_EXISTS');
      const id = randomUUID();
      stage = 'owner-insert';
      await tx.insert(adminUsers).values({ id, email, passwordHash, role: 'owner' });
      stage = 'audit-insert';
      await tx.insert(auditLogs).values({ id: randomUUID(), actorId: id, action: 'auth.bootstrap', entityType: 'admin_user', entityId: id });
      stage = 'commit';
    });
    return { success: true, ownerCreated: true, credentialsExposed: false };
  } catch (error) { return sanitizedFailure(error, stage); }
  finally {
    // Cleanup failures must not hide the original error or a confirmed commit.
    if (locked) await connection.query("SELECT RELEASE_LOCK('portfolio_initial_owner')").catch(() => { connection.destroy(); });
    await connection?.end().catch(() => {});
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const result = args.some(arg => arg !== '--check') ? sanitizedFailure(failure('INVALID_ARGUMENT'), 'arguments') : await runBootstrap({ checkOnly: args.includes('--check') });
  if (result.success) console.log(JSON.stringify(result));
  else { console.error(JSON.stringify(result)); process.exitCode = 1; }
}
