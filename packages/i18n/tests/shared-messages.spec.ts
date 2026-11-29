import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import en from "../messages/shared/en.json";
import { DEFAULT_LANG, LOCALES } from "../src/locales";
import { loadSharedMessages, withEnglishFallback } from "../src/shared-messages";

const PKG = join(__dirname, "..");
const readDictionary = (code: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(PKG, "messages", "shared", `${code}.json`), "utf8")) as Record<string, unknown>;

type Key = keyof typeof en;
const ENGLISH_KEYS = Object.keys(en) as Key[];
const OTHER_LANGS = LOCALES.map((locale) => locale.code).filter((code) => code !== DEFAULT_LANG);

test("English is returned as written", async () => {
  expect(await loadSharedMessages(DEFAULT_LANG)).toEqual(en);
});

test("each call returns its own copy", async () => {
  const key = ENGLISH_KEYS[0]!;
  const first = await loadSharedMessages(DEFAULT_LANG);
  first[key] = "changed";
  const second = await loadSharedMessages(DEFAULT_LANG);
  expect(second[key]).toBe(en[key]);
});

// The loaders are literal import() calls so a bundler emits one chunk per
// language. Plain Node refuses to import JSON without an import attribute that
// Next does not need, so the table is checked in the source: every language
// has exactly one loader, and it points at that language's own file.
test("every language has a loader for its own file", () => {
  const source = readFileSync(join(PKG, "src", "shared-messages.ts"), "utf8");
  const pairs = [...source.matchAll(/^\s*(\w+): \(\) => import\("\.\.\/messages\/shared\/(\w+)\.json"\),?\s*$/gm)].map(
    ([, lang, file]) => [lang, file],
  );
  expect(pairs.map(([lang]) => lang).sort()).toEqual([...OTHER_LANGS].sort());
  for (const [lang, file] of pairs) expect(file, `loader for ${lang}`).toBe(lang);
});

for (const code of OTHER_LANGS) {
  test(`${code}: English keys in English order, every string taken from ${code}.json`, () => {
    const own = readDictionary(code);
    const messages = withEnglishFallback(own);
    expect(Object.keys(messages)).toEqual(ENGLISH_KEYS);
    for (const key of ENGLISH_KEYS) {
      const value = own[key];
      const expected = typeof value === "string" && value.trim() !== "" ? value : en[key];
      expect(messages[key], key).toBe(expected);
    }
  });
}

test("a missing, empty or non-string translation falls back to English", () => {
  const [first, second, third, fourth] = ENGLISH_KEYS as [Key, Key, Key, Key];
  const messages = withEnglishFallback({
    [first]: "translated",
    [second]: "",
    [third]: "   ",
    [fourth]: 42,
    "not.a.key": "ignored",
  });
  expect(messages[first]).toBe("translated");
  expect(messages[second]).toBe(en[second]);
  expect(messages[third]).toBe(en[third]);
  expect(messages[fourth]).toBe(en[fourth]);
  expect(Object.keys(messages)).toEqual(ENGLISH_KEYS);
});
