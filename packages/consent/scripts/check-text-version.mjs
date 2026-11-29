// Fails when the consent texts changed but CONSENT_TEXT_VERSION did not
// (platform standard, shared-sections-texts.md, section 1.5).
// No dependencies. Usage:
//   node scripts/check-text-version.mjs            check against consent-text.lock.json
//   node scripts/check-text-version.mjs --update   rewrite the lock (only after a version bump)
//
// The fingerprint (SHA-256) covers:
//   - every `cookie.*` and `consent.*` key of every messages/shared/<lang>.json, read as JSON
//     (independent of key order and line endings), as "<lang>\t<key>\t<value>" lines sorted
//     by language and key;
//   - the set of consent categories: CONSENT_PURPOSES and CATEGORY_PURPOSE from src/model.ts,
//     extracted from the source with regular expressions (TypeScript is not executed).
//
// Deliberately NOT covered: the legal documents the consent refers to (Cookie Notice,
// Consent to Processing). Their texts are not in this code (sections/src/legal.ts:
// LegalDocumentSource - the source is not chosen yet); their version will be kept by the
// documents themselves.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const pkgDir = resolve(here, "..");
const modelFile = join(pkgDir, "src/model.ts");
const messagesDir = resolve(pkgDir, "../i18n/messages/shared");
const lockFile = join(pkgDir, "consent-text.lock.json");
const UPDATE_CMD = "pnpm --filter @repo/consent consent-text:update";

function fail(msg) {
  console.error(`consent text: ${msg}`);
  process.exit(1);
}

function readModel() {
  const src = readFileSync(modelFile, "utf8");

  const ver = /export const CONSENT_TEXT_VERSION = "([^"]+)";/.exec(src);
  if (!ver) fail("cannot find `export const CONSENT_TEXT_VERSION = \"...\";` in src/model.ts");

  const purposes = /export const CONSENT_PURPOSES = \[([^\]]*)\] as const;/.exec(src);
  if (!purposes) fail("cannot parse CONSENT_PURPOSES in src/model.ts (expected `export const CONSENT_PURPOSES = [...] as const;`)");
  const purposeList = [...purposes[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  if (purposeList.length === 0) fail("CONSENT_PURPOSES parsed to an empty list");

  const cat = /export const CATEGORY_PURPOSE = \{([^}]*)\} as const/.exec(src);
  if (!cat) fail("cannot parse CATEGORY_PURPOSE in src/model.ts (expected `export const CATEGORY_PURPOSE = {...} as const`)");
  const pairs = [...cat[1].matchAll(/(\w+)\s*:\s*"([^"]+)"/g)].map((m) => `${m[1]}=${m[2]}`);
  if (pairs.length === 0) fail("CATEGORY_PURPOSE parsed to an empty map");

  return { version: ver[1], purposeList, pairs };
}

function readMessages() {
  if (!existsSync(messagesDir)) fail(`messages directory not found: ${messagesDir}`);
  const files = readdirSync(messagesDir).filter((f) => f.endsWith(".json")).sort();
  if (files.length === 0) fail("no language files found in messages/shared");
  const rows = [];
  const counts = new Map();
  for (const file of files) {
    const lang = file.slice(0, -".json".length);
    const data = JSON.parse(readFileSync(join(messagesDir, file), "utf8"));
    const flat = new Map();
    const walk = (node, prefix) => {
      if (node !== null && typeof node === "object" && !Array.isArray(node)) {
        for (const [k, v] of Object.entries(node)) walk(v, prefix ? `${prefix}.${k}` : k);
      } else {
        flat.set(prefix, node);
      }
    };
    walk(data, "");
    let n = 0;
    for (const [key, value] of flat) {
      if (!/^(cookie|consent)\./.test(key)) continue;
      rows.push({ lang, key, line: `${lang}\t${key}\t${JSON.stringify(value)}` });
      n++;
    }
    counts.set(lang, n);
  }
  const distinct = new Set(counts.values());
  if (distinct.size !== 1) {
    const detail = [...counts].map(([l, n]) => `${l}=${n}`).join(", ");
    fail(`languages have different numbers of cookie.*/consent.* keys: ${detail}`);
  }
  const keys = [...distinct][0];
  if (keys === 0) fail("no cookie.* or consent.* keys found");
  rows.sort((a, b) => (a.lang < b.lang ? -1 : a.lang > b.lang ? 1 : a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { rows, languages: counts.size, keys };
}

const model = readModel();
const { rows, languages, keys } = readMessages();
const canonical = [
  ...rows.map((r) => r.line),
  `purposes\t${model.purposeList.join(",")}`,
  `category-purpose\t${[...model.pairs].sort().join(",")}`,
].join("\n");
const sha256 = createHash("sha256").update(canonical, "utf8").digest("hex");

const lock = existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, "utf8")) : null;
const update = process.argv.includes("--update");

const BUMP =
  `consent texts changed but CONSENT_TEXT_VERSION is still ${model.version}. ` +
  `Change CONSENT_TEXT_VERSION in packages/consent/src/model.ts (standard, section 1.5), ` +
  `then run: ${UPDATE_CMD}`;

if (lock && lock.version === model.version && lock.sha256 !== sha256) fail(BUMP);

if (update) {
  const next = { version: model.version, sha256, languages, keys };
  writeFileSync(lockFile, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`consent text: wrote consent-text.lock.json (version ${model.version}, ${languages} languages, ${keys} keys, sha256 ${sha256.slice(0, 12)}...)`);
  process.exit(0);
}

if (!lock) fail(`consent-text.lock.json is missing. Run: ${UPDATE_CMD}`);
if (lock.version !== model.version) {
  fail(`CONSENT_TEXT_VERSION is ${model.version} but consent-text.lock.json has ${lock.version}: version changed, lock not updated. Run: ${UPDATE_CMD}`);
}
console.log(`consent text: version ${model.version}, ${languages} languages, ${keys} keys — ok`);
