import "server-only";

import { execFile } from "node:child_process";
import { localPreviewEnabled, localPreviewRequestAllowed } from "../local-preview";
import { colorColumns, validHex } from "../theme";
import { RepositoryError } from "./result";
import { settingsFields, type SettingsRecord, type SettingsStore, type SettingsUpdate } from "./settings";

const database = "sparklab_theme_preview";
const role = "sparklab_theme_editor";
const loopback = "127.0.0.1";

function localDatabase() {
  if (!localPreviewEnabled()) return null;
  const value = process.env.SPARKLAB_LOCAL_THEME_DATABASE_URL;
  if (!value) return null;
  try {
    const url = new URL(value);
    if ((url.protocol === "postgresql:" || url.protocol === "postgres:") &&
        url.username === role && url.hostname === loopback && url.port &&
        url.pathname === "/" + database && !url.search && !url.hash) {
      return { port: url.port, password: decodeURIComponent(url.password) };
    }
  } catch { /* An invalid URL leaves local publishing disabled. */ }
  return null;
}

export function localThemeReadEnabled() {
  return localDatabase() !== null;
}

export function localThemeRequestAllowed(request: Pick<Headers, "get">, requireOrigin = false) {
  return localThemeReadEnabled() && localPreviewRequestAllowed(request, requireOrigin);
}

function query(sql: string, operation: string): Promise<SettingsRecord | null> {
  const connection = localDatabase();
  if (!connection) return Promise.reject(new RepositoryError(operation));

  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => /^(path|systemroot|windir)$/i.test(name)));
  const childEnv: NodeJS.ProcessEnv = {
    ...env,
    NODE_ENV: "development",
    PGHOST: loopback,
    PGPORT: connection.port,
    PGUSER: role,
    PGPASSWORD: connection.password,
    PGDATABASE: database,
    PGCONNECT_TIMEOUT: "3",
    PGOPTIONS: "-c statement_timeout=5000 -c lock_timeout=3000",
    PGCLIENTENCODING: "UTF8",
    PGSSLMODE: "disable",
  };
  return new Promise((resolve, reject) => {
    const child = execFile("psql", ["-X", "-w", "-qAt", "-v", "ON_ERROR_STOP=1"], {
      env: childEnv, encoding: "utf8", timeout: 8000, maxBuffer: 32_768,
    }, (error, stdout) => {
      if (error) return reject(new RepositoryError(operation));
      try {
        const result = stdout.trim();
        resolve(result ? JSON.parse(result) as SettingsRecord : null);
      } catch {
        reject(new RepositoryError(operation));
      }
    });
    child.stdin?.on("error", () => { /* execFile reports process failures. */ });
    child.stdin?.end(sql);
  });
}

export const localThemeStore: SettingsStore = {
  getSingleton() {
    return query(`select row_to_json(settings) from
      (select ${settingsFields} from public.site_settings where id = 1) as settings;\n`, "read local theme");
  },
  updateSingleton(values: SettingsUpdate) {
    const columns = Object.values(colorColumns);
    if (Object.keys(values).length !== columns.length || !columns.every(column => validHex(values[column]))) {
      return Promise.reject(new RepositoryError("write local theme"));
    }
    const assignments = columns.map(column => `${column} = '${values[column]}'`).join(", ");
    return query(`with saved as (
      update public.site_settings set ${assignments} where id = 1 returning ${settingsFields}
    ) select row_to_json(saved) from saved;\n`, "write local theme");
  },
};
