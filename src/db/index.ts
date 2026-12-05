import "server-only";
import { drizzle } from "drizzle-orm/mysql2";
import { createPool, type Pool } from "mysql2/promise";
import { getDatabaseConfig } from "./config";
import * as schema from "./schema";

const state = globalThis as typeof globalThis & { portfolioMysqlPool?: Pool };

export function getPool() {
  if (!state.portfolioMysqlPool) {
    state.portfolioMysqlPool = createPool({
    ...getDatabaseConfig(), connectionLimit: 5, maxIdle: 2, idleTimeout: 30000,
    waitForConnections: true, queueLimit: 20,
    });
    state.portfolioMysqlPool.pool.on("connection", connection => {
      connection.query("SET time_zone = '+00:00'", error => { if (error) connection.destroy(); });
    });
  }
  return state.portfolioMysqlPool;
}

export function getDatabase() {
  return drizzle({ client: getPool(), schema, mode: "default", logger: false });
}
