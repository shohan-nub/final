import { loadEnvFile } from "node:process";
import { defineConfig } from "drizzle-kit";
import { getDatabaseConfig } from "./src/db/config";

try { loadEnvFile(".env.local"); } catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw new Error("Unable to load local environment configuration.");
}
const config = getDatabaseConfig();
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "mysql",
  dbCredentials: {
    host: config.host!, port: config.port!, user: config.user!, password: config.password!, database: config.database!,
    ssl: config.ssl as { rejectUnauthorized: boolean; ca?: string; minVersion: string },
  },
  strict: true,
  verbose: false,
});
