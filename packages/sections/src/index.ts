export { SiteFooter } from "./SiteFooter";
export type { BuyerPage, FooterClasses, SiteFooterProps } from "./SiteFooter";
export { LegalPage } from "./LegalPage";
export type { LegalPageClasses } from "./LegalPage";
export { ContactPage } from "./ContactPage";
export type { ContactPageClasses } from "./ContactPage";
export { SellerInfo } from "./SellerInfo";
export { readSectionsConfig } from "./config";
export type { SectionsConfig, SellerInfo as SellerDetails } from "./config";
export {
  CONTACT_PATH,
  LEGAL_SLUGS,
  LEGAL_SLUG_KIND,
  LEGAL_TITLE_KEYS,
  isLegalSlug,
  legalPath,
  legalSlugForKind,
  type LegalDocument,
  type LegalDocumentKind,
  type LegalDocumentSource,
  type LegalSlug,
} from "./legal";
export { fill, fillNodes } from "./format";
export { contactMetadata, legalMetadata } from "./metadata";
