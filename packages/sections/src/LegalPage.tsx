import type { Lang } from "@repo/i18n";
import { loadSharedMessages } from "@repo/i18n/shared-messages";
import { readSectionsConfig, type SectionsConfig } from "./config";
import { LEGAL_TITLE_KEYS, type LegalDocumentSource, type LegalSlug } from "./legal";

export interface LegalPageClasses {
  page?: string;
  title?: string;
  note?: string;
  meta?: string;
  body?: string;
}

// The one template for every legal page of every site.
//
// Texts are not published before the public launch and counsel's review
// (rule 06), so unless the launch switch is on AND a source hands over a
// document, the page shows the title and the note only. The note is the shared
// "pending legal review" string. A document that counsel has not reviewed keeps
// the note even when it is shown.
export async function LegalPage({
  slug,
  lang,
  source,
  config = readSectionsConfig(),
  classes = {},
}: {
  slug: LegalSlug;
  lang: Lang;
  source?: LegalDocumentSource;
  config?: SectionsConfig;
  classes?: LegalPageClasses;
}) {
  const t = await loadSharedMessages(lang);
  const document = config.publicLaunch && source ? await source.get(slug, lang) : null;
  const showNote = !document || !document.reviewedByCounsel;

  return (
    <article className={`mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 ${classes.page ?? ""}`}>
      <h1 className={`[overflow-wrap:anywhere] ${classes.title ?? ""}`}>{t[LEGAL_TITLE_KEYS[slug]]}</h1>
      {showNote && (
        <p className={classes.note} data-testid="legal-note">
          {t["footer.legal.reviewNote"]}
        </p>
      )}
      {document && (
        <>
          <p className={classes.meta}>
            {t["footer.version"]} {document.version}
          </p>
          <div className={classes.body}>
            {document.body
              .split(/\n\s*\n/)
              .map((paragraph) => paragraph.trim())
              .filter(Boolean)
              .map((paragraph, index) => (
                <p key={index} className="mt-4 whitespace-pre-line">
                  {paragraph}
                </p>
              ))}
          </div>
        </>
      )}
    </article>
  );
}
