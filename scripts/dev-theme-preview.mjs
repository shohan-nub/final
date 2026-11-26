import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const port = process.env.PORT || "3000";
const child = spawn(process.execPath, [
  require.resolve("next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", port,
], {
  stdio: "inherit",
  env: { ...process.env, NODE_ENV: "development", SPARKLAB_LOCAL_THEME_PREVIEW: "1" },
});

child.once("exit", code => { process.exitCode = code ?? 1; });
child.once("error", () => {
  console.error("Could not start the local SparkLab theme preview.");
  process.exitCode = 1;
});
