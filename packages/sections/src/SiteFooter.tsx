import { LOCALES, type Lang } from "@repo/i18n";
import { Flag, LanguageLink, Link } from "@repo/i18n/client";
import { loadSharedMessages } from "@repo/i18n/shared-messages";
import type { ReactNode } from "react";
import { readSectionsConfig, type SectionsConfig } from "./config";
import { CONTACT_PATH, LEGAL_TITLE_KEYS, legalPath, type LegalSlug } from "./legal";
import { SellerInfo } from "./SellerInfo";

export type BuyerPage = "shipping" | "refunds" | "contact";

// Theme belongs to the site; the markup, order and rules belong here. Every
// entry is optional and carries Tailwind classes of the site's own theme.
export interface FooterClasses {
  root?: string;
  container?: string;
  // The row with the brand slot and the site's own columns.
  main?: string;
  // The row with the shared groups: customer service, legal, seller.
  shared?: string;
  heading?: string;
  link?: string;
  text?: string;
  divider?: string;
  languageActive?: string;
  languageIdle?: string;
  flag?: string;
  button?: string;
}

export interface SiteFooterProps {
  lang: Lang;
  // Slot: logo, tagline. Whatever the site wants in its first column.
  brand?: ReactNode;
  // Slot: the site's own columns, as grid children of `classes.main`.
  columns?: ReactNode;
  // Slot above the footer, such as a decorative stripe.
  top?: ReactNode;
  // The copyright line is the site's own text.
  copyright: ReactNode;
  // Customer-service entries. A site that sells nothing physical can leave
  // "shipping" out. Entries that are legal pages appear only after launch.
  buyerPages?: readonly BuyerPage[];
  legalPages?: readonly LegalSlug[];
  config?: SectionsConfig;
  // Slot for the cookie settings button (the banner is a later package). With
  // no function the button is not rendered. Receives the translated label.
  renderCookieSettings?: (label: string) => ReactNode;
  classes?: FooterClasses;
}

const DEFAULT_LEGAL_PAGES: readonly LegalSlug[] = [
  "privacy",
  "terms",
  "cookies",
  "privacy-choices",
  "accessibility",
  "disclaimer",
  "ai",
];

const DEFAULT_BUYER_PAGES: readonly BuyerPage[] = ["shipping", "refunds", "contact"];

const BUYER_TARGET = {
  shipping: { href: legalPath("shipping"), key: "footer.buyer.shipping", legal: true },
  refunds: { href: legalPath("refunds"), key: "footer.buyer.returns", legal: true },
  contact: { href: CONTACT_PATH, key: "footer.buyer.contact", legal: false },
} as const;

export async function SiteFooter({
  lang,
  brand,
  columns,
  top,
  copyright,
  buyerPages = DEFAULT_BUYER_PAGES,
  legalPages = DEFAULT_LEGAL_PAGES,
  config = readSectionsConfig(),
  renderCookieSettings,
  classes = {},
}: SiteFooterProps) {
  const t = await loadSharedMessages(lang);

  // Only entries that have a page, and legal ones only after the public launch.
  const buyerLinks = buyerPages
    .map((page) => BUYER_TARGET[page])
    .filter((target) => !target.legal || config.publicLaunch);
  const legalLinks = config.publicLaunch ? legalPages : [];
  const cookieButton = renderCookieSettings?.(t["footer.cookieSettings"]);

  const heading = classes.heading;
  const link = classes.link;

  return (
    <footer className={classes.root}>
      {top}
      <div className={`mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 ${classes.container ?? ""}`}>
        <div className={`grid gap-10 ${classes.main ?? ""}`}>
          {brand && <div>{brand}</div>}
          {columns}
        </div>

        <div className={`grid gap-8 sm:grid-cols-2 lg:grid-cols-3 ${classes.shared ?? ""}`}>
          {buyerLinks.length > 0 && (
            <nav aria-labelledby="footer-buyer-heading">
              <p id="footer-buyer-heading" className={heading}>
                {t["footer.buyer.heading"]}
              </p>
              <ul className="mt-4 space-y-2.5">
                {buyerLinks.map((target) => (
                  <li key={target.href}>
                    <Link href={target.href} className={link}>
                      {t[target.key]}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {legalLinks.length > 0 && (
            <nav aria-labelledby="footer-legal-heading">
              <p id="footer-legal-heading" className={heading}>
                {t["footer.legal.heading"]}
              </p>
              <ul className="mt-4 space-y-2.5">
                {legalLinks.map((slug) => (
                  <li key={slug}>
                    <Link href={legalPath(slug)} className={link}>
                      {t[LEGAL_TITLE_KEYS[slug]]}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <SellerInfo seller={config.seller} heading={t["footer.seller"]} headingClassName={heading} className={classes.text} />
        </div>

        <div
          className={`flex flex-col gap-5 border-t pt-6 pb-8 sm:flex-row sm:items-center sm:justify-between ${classes.divider ?? ""}`}
        >
          <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 ${classes.text ?? ""}`}>
            <div>{copyright}</div>
            <p data-testid="app-version">
              {t["footer.version"]} {config.version}
            </p>
            {cookieButton}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t["footer.language"]}>
            {LOCALES.map((locale) => (
              <LanguageLink
                key={locale.code}
                lang={locale.code}
                title={locale.native}
                aria-label={locale.native}
                className={`rounded-md p-1 transition ${
                  // LanguageLink marks the current one with aria-current; the
                  // site styles it through these two classes.
                  lang === locale.code ? (classes.languageActive ?? "") : (classes.languageIdle ?? "")
                }`}
              >
                <Flag code={locale.code} className={`block h-3.5 w-5 shrink-0 rounded-[2px] ${classes.flag ?? ""}`} />
              </LanguageLink>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
