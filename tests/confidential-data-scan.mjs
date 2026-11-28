// READ-ONLY scan of Supabase for confidential client/project names, so the owner can edit
// those rows in the Admin Panel. Only SELECT and Storage list calls; nothing is written.
// Prints table/row/field and the matched name, never credentials or full values.
// Usage: node --env-file=.env.local tests/confidential-data-scan.mjs
import { createClient } from "@supabase/supabase-js";

const names = /\b(ILUF|Huse|Soltek|Nexr|Sentra|Rivora|Sleep ?Plugg?|AirFi|Echo|Solbex|Payland|QuantumCore|Soltex|Khadi)\b/i;
// Reads the way the app does: publishable key, then a read-only sign-in with the test Admin
// account (from .env.local, never printed) so unpublished rows are visible too.
const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
const signIn = await client.auth.signInWithPassword({ email: process.env.SPARKLAB_TEST_EMAIL, password: process.env.SPARKLAB_TEST_PASSWORD });
console.log(signIn.error ? "admin sign-in failed; scanning public rows only" : "signed in (read-only scan)");
const findings = [];
const scan = (table, row, label) => {
  for (const [field, value] of Object.entries(row)) {
    const text = typeof value === "string" ? value : value && typeof value === "object" ? JSON.stringify(value) : "";
    const match = text.match(names);
    if (match) findings.push({ where: table, row: label, field, name: match[0] });
  }
};

for (const table of ["project_categories", "projects", "project_media"]) {
  const { data, error } = await client.from(table).select("*");
  if (error) { findings.push({ where: table, row: "-", field: "-", name: "READ ERROR " + error.code }); continue; }
  for (const row of data) scan(table, row, row.slug ?? row.id);
}
const { data: settings, error: settingsError } = await client.from("site_settings").select("visual_overrides").eq("id", 1).maybeSingle();
if (settingsError) findings.push({ where: "site_settings", row: "-", field: "-", name: "READ ERROR " + settingsError.code });
for (const [slot, entry] of Object.entries(settings?.visual_overrides ?? {})) {
  const slotMatch = slot.match(names);
  if (slotMatch) findings.push({ where: "site_settings.visual_overrides", row: slot, field: "(key = slot id)", name: slotMatch[0] });
  scan("site_settings.visual_overrides", entry, slot);
}
async function list(prefix) {
  const { data, error } = await client.storage.from("portfolio-media").list(prefix, { limit: 1000 });
  if (error) return;
  for (const item of data) {
    const path = prefix ? `${prefix}/${item.name}` : item.name;
    if (!item.id) await list(path); // folder
    else { const match = path.match(names); if (match) findings.push({ where: "storage portfolio-media", row: path, field: "object name", name: match[0] }); }
  }
}
await list("");
await client.auth.signOut({ scope: "local" });
console.table(findings);
console.log(`${findings.length} field(s) contain a confidential name. Nothing was modified.`);
