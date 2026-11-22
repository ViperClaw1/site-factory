// Static checks on the migrations; no dependencies, no database.
// Rules come from the part A concept (4.4) and ADR-008 / ADR-012.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "supabase", "migrations");
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const errors = [];

for (const [i, file] of files.entries()) {
  if (!/^\d{14}_[a-z0-9_]+\.sql$/.test(file)) errors.push(`${file}: bad file name`);
  const sql = readFileSync(join(dir, file), "utf8");
  const code = sql.replace(/^[ \t]*--.*$/gm, "");
  const isSupabaseOnly = file.includes("_auth_link") || file.endsWith("_supabase.sql");

  if (!isSupabaseOnly) {
    if (/\bauth\.|\b(anon|authenticated|service_role)\b/.test(code)) {
      errors.push(`${file}: refers to the auth schema or a Supabase role`);
    }
  }
  if (/\b(ip_address|user_agent)\b/i.test(code)) errors.push(`${file}: stores ip or user agent`);
  if (/\b(numeric|decimal|money|real|double precision|float)\b/i.test(code)) {
    errors.push(`${file}: money-like or float type in part A`);
  }
  if ((code.match(/\$\$/g) ?? []).length % 2 !== 0) errors.push(`${file}: unbalanced $$`);
  if (((code.match(/\(/g) ?? []).length) !== ((code.match(/\)/g) ?? []).length)) {
    errors.push(`${file}: unbalanced parentheses`);
  }
  for (const m of code.matchAll(/create\s+table\s+(?!if not exists)(\w+)/gi)) {
    errors.push(`${file}: create table ${m[1]} without if not exists`);
  }
  for (const m of code.matchAll(/create\s+table\s+if\s+not\s+exists\s+(\w+)\s*\(([\s\S]*?)\n\);/gi)) {
    if (!/created_at/.test(m[2]) || !/updated_at/.test(m[2])) {
      errors.push(`${file}: table ${m[1]} lacks created_at/updated_at`);
    }
  }
  for (const m of code.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(\w+)(?:(?!\$\$)[\s\S])*?security\s+definer(?:(?!\$\$)[\s\S])*?\$\$/gi)) {
    if (!/set\s+search_path\s*=\s*public/i.test(m[0])) errors.push(`${file}: ${m[1]} lacks search_path`);
    if (!new RegExp(`revoke\\s+execute\\s+on\\s+function\\s+${m[1]}\\b[\\s\\S]*?from\\s+public`, "i").test(code)) {
      errors.push(`${file}: ${m[1]} lacks revoke execute from public`);
    }
  }
  if (i > 0 && file <= files[i - 1]) errors.push(`${file}: not in order`);
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`@repo/db: ${files.length} migrations checked`);
