import { alternates, type Lang } from "@repo/i18n";
import { loadSharedMessages } from "@repo/i18n/shared-messages";
import type { Metadata } from "next";
import { readSectionsConfig } from "./config";
import { CONTACT_PATH, LEGAL_TITLE_KEYS, legalPath, type LegalSlug } from "./legal";

// Titles come from the shared dictionary, so they follow the page language.
// Before the public launch a legal page holds only a title and a placeholder;
// it is not linked from the footer, but its address still answers, so search
// engines are asked not to index it. Page metadata replaces the layout's
// `robots` as a whole, so this repeats the sites' current site-wide
// noindex/nofollow rather than weakening it, and still holds once that is
// dropped while the launch switch stays off.
export async function legalMetadata(slug: LegalSlug, lang: Lang): Promise<Metadata> {
  const t = await loadSharedMessages(lang);
  const metadata: Metadata = { title: t[LEGAL_TITLE_KEYS[slug]], alternates: alternates(legalPath(slug), lang) };
  if (!readSectionsConfig().publicLaunch) metadata.robots = { index: false, follow: false };
  return metadata;
}

export async function contactMetadata(lang: Lang): Promise<Metadata> {
  const t = await loadSharedMessages(lang);
  return { title: t["form.contact.title"], alternates: alternates(CONTACT_PATH, lang) };
}
