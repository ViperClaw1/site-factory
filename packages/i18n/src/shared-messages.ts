import en from "../messages/shared/en.json";
import { DEFAULT_LANG, type Lang } from "./locales";

export type SharedMessageKey = keyof typeof en;
export type SharedMessages = Record<SharedMessageKey, string>;

type Loader = () => Promise<{ default: Record<string, unknown> }>;

// Explicit table: bundlers resolve literal import() paths reliably and emit one
// chunk per language, so a site does not ship all 19 dictionaries at once.
const loaders: Record<Exclude<Lang, "en">, Loader> = {
  de: () => import("../messages/shared/de.json"),
  fr: () => import("../messages/shared/fr.json"),
  es: () => import("../messages/shared/es.json"),
  pt: () => import("../messages/shared/pt.json"),
  it: () => import("../messages/shared/it.json"),
  tr: () => import("../messages/shared/tr.json"),
  ru: () => import("../messages/shared/ru.json"),
  zh: () => import("../messages/shared/zh.json"),
  ja: () => import("../messages/shared/ja.json"),
  ko: () => import("../messages/shared/ko.json"),
  ar: () => import("../messages/shared/ar.json"),
  id: () => import("../messages/shared/id.json"),
  hi: () => import("../messages/shared/hi.json"),
  vi: () => import("../messages/shared/vi.json"),
  th: () => import("../messages/shared/th.json"),
  sw: () => import("../messages/shared/sw.json"),
  ha: () => import("../messages/shared/ha.json"),
  am: () => import("../messages/shared/am.json"),
};

// Strings are ICU MessageFormat; they are returned as-is, formatting is up to the caller.
export async function loadSharedMessages(lang: Lang): Promise<SharedMessages> {
  const result: SharedMessages = { ...en };
  if (lang === DEFAULT_LANG) return result;
  const mod = await loaders[lang as Exclude<Lang, "en">]();
  const own = mod.default;
  for (const key of Object.keys(en) as SharedMessageKey[]) {
    const value = own[key];
    if (typeof value === "string" && value.trim() !== "") result[key] = value;
  }
  return result;
}
