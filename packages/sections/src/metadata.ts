import { alternates, type Lang } from "@repo/i18n";
import { loadSharedMessages } from "@repo/i18n/shared-messages";
import type { Metadata } from "next";
import { CONTACT_PATH, LEGAL_TITLE_KEYS, legalPath, type LegalSlug } from "./legal";

// Titles come from the shared dictionary, so they follow the page language.
export async function legalMetadata(slug: LegalSlug, lang: Lang): Promise<Metadata> {
  const t = await loadSharedMessages(lang);
  return { title: t[LEGAL_TITLE_KEYS[slug]], alternates: alternates(legalPath(slug), lang) };
}

export async function contactMetadata(lang: Lang): Promise<Metadata> {
  const t = await loadSharedMessages(lang);
  return { title: t["form.contact.title"], alternates: alternates(CONTACT_PATH, lang) };
}
