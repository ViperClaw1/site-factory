// Checks messages/shared/*.json against en.json. No dependencies.
// Usage: node scripts/check-shared-messages.mjs [dir]
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.argv[2] ?? join(here, "../messages/shared"));

// Language code -> BCP 47 tag; mirrors LOCALES in src/locales.ts (checked against it below).
const TAGS = {
  en: "en", de: "de", fr: "fr", es: "es", pt: "pt-BR", it: "it", tr: "tr", ru: "ru", zh: "zh-CN",
  ja: "ja", ko: "ko", ar: "ar", id: "id", hi: "hi", vi: "vi", th: "th", sw: "sw", ha: "ha", am: "am",
};

const errors = [];
const err = (file, key, msg) => errors.push(`${file}${key ? ` [${key}]` : ""}: ${msg}`);

// ---- minimal ICU parser: collects arguments, plural/select branches ----
function matchBrace(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === "{") depth++;
    else if (s[i] === "}" && --depth === 0) return i;
  }
  return -1;
}

// Returns { args: Map<name, {type, branches?: string[]}>, problems: string[] }.
function analyse(msg) {
  const args = new Map();
  const problems = [];
  const walk = (s) => {
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "}") { problems.push("unmatched }"); continue; }
      if (s[i] !== "{") continue;
      const end = matchBrace(s, i);
      if (end < 0) { problems.push("unclosed {"); return; }
      const inner = s.slice(i + 1, end);
      const m = /^\s*([^\s,{}]+)\s*(?:,\s*(plural|select)\s*,([\s\S]*))?$/.exec(inner);
      if (!m) { problems.push(`cannot parse argument: {${inner.slice(0, 30)}}`); i = end; continue; }
      const [, name, type, rest] = m;
      if (!type) {
        if (!args.has(name)) args.set(name, { type: "simple" });
      } else {
        const branches = [];
        let j = 0;
        while (j < rest.length) {
          const km = /^\s*([^\s{}]+)\s*\{/.exec(rest.slice(j));
          if (!km) {
            if (rest.slice(j).trim() !== "") problems.push(`bad branch syntax in ${name}`);
            break;
          }
          const open = j + km[0].length - 1;
          const close = matchBrace(rest, open);
          if (close < 0) { problems.push(`unclosed branch in ${name}`); break; }
          branches.push(km[1]);
          walk(rest.slice(open + 1, close));
          j = close + 1;
        }
        args.set(name, { type, branches });
      }
      i = end;
    }
  };
  walk(msg);
  return { args, problems };
}

function readJson(file) {
  const buf = readFileSync(join(dir, file));
  if (buf.includes(0)) err(file, "", "contains a 0x00 byte");
  try {
    const data = JSON.parse(buf.toString("utf8"));
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      err(file, "", "not a flat JSON object");
      return null;
    }
    return data;
  } catch (e) {
    err(file, "", `invalid JSON: ${e.message}`);
    return null;
  }
}

// ---- language set ----
const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
const codes = files.map((f) => f.slice(0, -5));
const expectedCodes = Object.keys(TAGS).sort();
if (JSON.stringify(codes) !== JSON.stringify(expectedCodes)) {
  err("(set)", "", `language files [${codes}] differ from expected [${expectedCodes}]`);
}
try {
  const src = readFileSync(join(here, "../src/locales.ts"), "utf8");
  const found = [...src.matchAll(/code:\s*"(\w+)"[^}]*?tag:\s*"([\w-]+)"/g)].map((m) => [m[1], m[2]]);
  for (const [code, tag] of found) {
    if (TAGS[code] !== tag) err("(set)", "", `tag for ${code} is ${TAGS[code]} here but ${tag} in locales.ts`);
  }
  if (found.length !== Object.keys(TAGS).length) err("(set)", "", `locales.ts has ${found.length} locales, script has ${Object.keys(TAGS).length}`);
} catch {
  // locales.ts is not next to the script (custom dir in a copy): skip the cross-check.
}

const en = readJson("en.json");
if (!en) { report(); }
const enKeys = Object.keys(en);
const enInfo = Object.fromEntries(enKeys.map((k) => [k, analyse(String(en[k]))]));
for (const k of enKeys) for (const p of enInfo[k].problems) err("en.json", k, p);

for (const file of files) {
  const code = file.slice(0, -5);
  const data = readJson(file);
  if (!data) continue;
  const keys = Object.keys(data);
  if (JSON.stringify(keys) !== JSON.stringify(enKeys)) {
    const missing = enKeys.filter((k) => !(k in data));
    const extra = keys.filter((k) => !(k in en));
    if (missing.length) err(file, "", `missing keys: ${missing.join(", ")}`);
    if (extra.length) err(file, "", `extra keys: ${extra.join(", ")}`);
    if (!missing.length && !extra.length) {
      const i = keys.findIndex((k, n) => k !== enKeys[n]);
      err(file, keys[i], `key order differs from en.json (position ${i + 1}, expected ${enKeys[i]})`);
    }
  }
  let categories = null;
  if (TAGS[code]) categories = new Set(new Intl.PluralRules(TAGS[code]).resolvedOptions().pluralCategories);
  for (const key of keys) {
    const value = data[key];
    if (typeof value !== "string" || value.trim() === "") { err(file, key, "value is not a non-empty string"); continue; }
    if (!(key in en)) continue;
    const { args, problems } = analyse(value);
    for (const p of problems) err(file, key, p);
    const ref = enInfo[key].args;
    const names = [...args.keys()].sort().join(",");
    const refNames = [...ref.keys()].sort().join(",");
    if (names !== refNames) err(file, key, `arguments {${names}} differ from en {${refNames}}`);
    for (const [name, info] of args) {
      const r = ref.get(name);
      if (r && r.type !== info.type) err(file, key, `argument ${name} is ${info.type}, en has ${r.type}`);
      if (info.type === "plural") {
        if (!info.branches.includes("other")) err(file, key, `plural ${name} has no "other" branch`);
        for (const b of info.branches) {
          if (/^=\d+$/.test(b)) continue;
          if (categories && !categories.has(b)) err(file, key, `plural ${name}: category "${b}" is not valid for ${TAGS[code]} (${[...categories].join("/")})`);
        }
      }
      if (info.type === "select" && r && r.type === "select") {
        const a = [...info.branches].sort().join(",");
        const b = [...r.branches].sort().join(",");
        if (a !== b) err(file, key, `select ${name} branches {${a}} differ from en {${b}}`);
      }
    }
  }
}

report();

function report() {
  if (errors.length) {
    console.error(errors.join("\n"));
    console.error(`\ncheck-shared-messages: ${errors.length} error(s)`);
    process.exit(1);
  }
  console.log(`check-shared-messages: ${files.length} files, ${enKeys.length} keys, 0 errors`);
  process.exit(0);
}
