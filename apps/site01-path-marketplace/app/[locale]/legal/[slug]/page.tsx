import { isLang, type Lang } from "@repo/i18n";
import { LEGAL_SLUGS, LegalPage, isLegalSlug, legalMetadata } from "@repo/sections";
import { notFound } from "next/navigation";
import { legalClasses } from "@/lib/sections-theme";

// Only the slugs of the shared scheme exist; any other address is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return LEGAL_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: { locale: Lang; slug: string } }) {
  if (!isLegalSlug(params.slug)) notFound();
  return legalMetadata(params.slug, params.locale);
}

export default function LegalRoute({ params }: { params: { locale: Lang; slug: string } }) {
  if (!isLang(params.locale) || !isLegalSlug(params.slug)) notFound();
  // No text source yet: the page shows the title and the note.
  return <LegalPage slug={params.slug} lang={params.locale} classes={legalClasses} />;
}
