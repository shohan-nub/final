import { readFileSync } from "node:fs";
import type { ConnectionOptions } from "mysql2";

// Node-only configuration. Never export a credential object to a public response.
export function getDatabaseConfig(): ConnectionOptions {
  const required = ["DB_HOST", "DB_PORT", "DB_USER", "DB_PASSWORD", "DB_NAME"] as const;
  const missing = required.filter(name => !process.env[name]);
  if (missing.length) throw Object.assign(new Error("Missing database configuration names: " + missing.join(", ")), { code: "DB_CONFIG_MISSING" });
  const port = Number(process.env.DB_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Object.assign(new Error("Invalid DB_PORT configuration."), { code: "DB_PORT_INVALID" });
  const host = process.env.DB_HOST!;
  // Only Hostinger's literal internal endpoint uses plain TCP. Never retry remote TLS in plaintext.
  const ssl = host === "127.0.0.1" ? undefined : {
    rejectUnauthorized: true,
    verifyIdentity: true,
    minVersion: "TLSv1.2" as const,
    ...(process.env.DB_SSL_CA_FILE ? { ca: readFileSync(process.env.DB_SSL_CA_FILE, "utf8") } : {}),
  };
  return {
    host: host.trim(),
    port,
    user: process.env.DB_USER!.trim(),
    password: process.env.DB_PASSWORD!,
    database: process.env.DB_NAME!.trim(),
    connectTimeout: 15000,
    charset: "utf8mb4",
    timezone: "Z",
    supportBigNumbers: true,
    bigNumberStrings: true,
    dateStrings: true,
    multipleStatements: false,
    enableKeepAlive: true,
    ...(ssl && { ssl }),
  };
}
