import type { Lang } from "@repo/i18n";
import { loadSharedMessages } from "@repo/i18n/shared-messages";
import { ContactForm, type ContactFormClasses } from "./ContactForm";
import { CONTACT_FORM_KEYS } from "./contact-keys";
import { readSectionsConfig, type SectionsConfig } from "./config";
import { pickMessages } from "./messages";
import { SellerInfo } from "./SellerInfo";

export interface ContactPageClasses {
  page?: string;
  title?: string;
  seller?: string;
  sellerHeading?: string;
  form?: ContactFormClasses;
}

// Contact page with the request form. Seller details are shown only when the
// site has them (config.ts).
export async function ContactPage({
  lang,
  siteName,
  endpoint,
  config = readSectionsConfig(),
  classes = {},
}: {
  lang: Lang;
  siteName: string;
  endpoint?: string;
  config?: SectionsConfig;
  classes?: ContactPageClasses;
}) {
  const t = await loadSharedMessages(lang);

  return (
    <section className={`mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 ${classes.page ?? ""}`}>
      <h1 className={`[overflow-wrap:anywhere] ${classes.title ?? ""}`}>{t["form.contact.title"]}</h1>
      <SellerInfo
        seller={config.seller}
        heading={t["footer.seller"]}
        className={classes.seller}
        headingClassName={classes.sellerHeading}
        as="h2"
      />
      <ContactForm
        messages={pickMessages(t, CONTACT_FORM_KEYS)}
        siteName={siteName}
        endpoint={endpoint}
        locale={lang}
        classes={classes.form}
      />
    </section>
  );
}
