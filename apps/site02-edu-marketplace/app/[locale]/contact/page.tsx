import { isLang, type Lang } from "@repo/i18n";
import { ContactPage, contactMetadata } from "@repo/sections";
import { notFound } from "next/navigation";
import { contactClasses } from "@/lib/sections-theme";

export function generateMetadata({ params }: { params: { locale: Lang } }) {
  return contactMetadata(params.locale);
}

export default function ContactRoute({ params }: { params: { locale: Lang } }) {
  if (!isLang(params.locale)) notFound();
  return <ContactPage lang={params.locale} siteName="Path.courses" classes={contactClasses} />;
}
