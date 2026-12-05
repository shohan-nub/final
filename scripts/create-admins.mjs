import { loadEnvFile } from 'node:process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { getDatabaseConfig } from '../src/db/config.ts';
import { hashPassword, verifyPassword } from '../src/db/passwords.ts';
import { hiddenInput } from './hidden-input.mjs';
import { createInterface } from 'node:readline/promises';

const ask = async (message) => {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(message)).trim();
  } finally {
    rl.close();
  }
};

const validEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;

async function main() {
  if (!process.stdin.isTTY) throw new Error('Run this in a real terminal.');

  loadEnvFile(fileURLToPath(new URL('../.env.local', import.meta.url)));
  const config = getDatabaseConfig();

  console.log('\n=== CREATE TWO ADDITIONAL ADMIN ACCOUNTS ===');
  console.log('Your existing Owner account will remain unchanged.\n');

  const ownerEmail = (await ask('Existing Owner email: ')).toLowerCase();
  const ownerPassword = await hiddenInput('Existing Owner password: ');

  if (!validEmail(ownerEmail)) throw new Error('Invalid Owner email.');

  const newAdmins = [];

  for (let i = 1; i <= 2; i++) {
    console.log(`\n--- New Admin ${i} ---`);

    const email = (await ask('Email: ')).toLowerCase();
    const password = await hiddenInput('Password (12-128 characters): ');
    const confirmation = await hiddenInput('Confirm password: ');

    if (!validEmail(email)) throw new Error(`Admin ${i}: Invalid email.`);
    if (password.length < 12 || password.length > 128 || password !== confirmation) {
      throw new Error(`Admin ${i}: Password invalid or does not match.`);
    }

    if (email === ownerEmail || newAdmins.some((a) => a.email === email)) {
      throw new Error('Duplicate email entered.');
    }

    newAdmins.push({
      email,
      passwordHash: await hashPassword(password),
    });
  }

  let connection;
  let inTransaction = false;

  try {
    connection = await mysql.createConnection(config);

    const [[db]] = await connection.query('SELECT DATABASE() AS name');
    if (db.name !== config.database) throw new Error('Database target mismatch.');

    const [owners] = await connection.execute(
      "SELECT id, password_hash, is_active FROM admin_users WHERE LOWER(email) = ? AND role = 'owner' LIMIT 1",
      [ownerEmail]
    );

    const owner = owners[0];

    if (!owner || Number(owner.is_active) !== 1 ||
        !(await verifyPassword(ownerPassword, owner.password_hash))) {
      throw new Error('Owner verification failed. No accounts created.');
    }

    await connection.beginTransaction();
    inTransaction = true;

    const [ownerCheck] = await connection.execute(
      "SELECT id FROM admin_users WHERE id = ? AND role = 'owner' AND is_active = 1 FOR UPDATE",
      [owner.id]
    );

    if (!ownerCheck.length) throw new Error('Owner account is no longer active.');

    const [existing] = await connection.execute(
      'SELECT email FROM admin_users WHERE LOWER(email) IN (?, ?)',
      newAdmins.map((a) => a.email)
    );

    if (existing.length) throw new Error('One or more email addresses already exist.');

    for (const admin of newAdmins) {
      const id = randomUUID();

      await connection.execute(
        `INSERT INTO admin_users (id, email, password_hash, role, is_active)
         VALUES (?, ?, ?, 'editor', 1)`,
        [id, admin.email, admin.passwordHash]
      );

      await connection.execute(
        `INSERT INTO audit_logs
         (id, actor_id, action, entity_type, entity_id, details)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          randomUUID(),
          owner.id,
          'auth.admin.created',
          'admin_user',
          id,
          JSON.stringify({ email: admin.email, role: 'editor' }),
        ]
      );
    }

    await connection.commit();
    inTransaction = false;

    console.log('\nSUCCESS: Both Admin accounts created.');
    for (const admin of newAdmins) console.log(`Created: ${admin.email}`);
    console.log('Passwords were not displayed or stored in this script.');
  } catch (error) {
    if (inTransaction) await connection?.rollback().catch(() => {});
    throw error;
  } finally {
    await connection?.end().catch(() => {});
  }
}

main().catch((error) => {
  console.error('\nFAILED:', error.code === 'ER_DUP_ENTRY'
    ? 'An email already exists. No duplicate account was created.'
    : error.message);
  process.exitCode = 1;
});
