import type { Lang } from "@repo/i18n";
import type { SharedMessageKey } from "./messages";

// One address scheme for every site: /{locale}/legal/{slug}. The slugs follow
// the English names of the draft documents (05-templates/legal/ in the
// standards repository), lower case with hyphens.
export const LEGAL_SLUGS = [
  "privacy",
  "terms",
  "cookies",
  "privacy-choices",
  "accessibility",
  "disclaimer",
  "refunds",
  "subscription",
  "shipping",
  "community",
  "consent",
  "ai",
] as const;

export type LegalSlug = (typeof LEGAL_SLUGS)[number];

export function isLegalSlug(value: unknown): value is LegalSlug {
  return typeof value === "string" && (LEGAL_SLUGS as readonly string[]).includes(value);
}

export function legalPath(slug: LegalSlug): string {
  return `/legal/${slug}`;
}

export const CONTACT_PATH = "/contact";

// The `kind` of each page's document in the `legal_documents` table
// (packages/db, migration 20261120000000_reference.sql). Two kinds have no page
// of their own: `contact_page` is the contact page, `seller_info` a footer block.
export const LEGAL_SLUG_KIND = {
  privacy: "privacy_policy",
  terms: "terms_of_use_and_sale",
  cookies: "cookie_notice",
  "privacy-choices": "your_privacy_choices",
  accessibility: "accessibility_statement",
  disclaimer: "disclaimer",
  refunds: "refund_and_cancellation",
  subscription: "subscription_terms",
  shipping: "shipping_and_returns",
  community: "community_guidelines",
  consent: "consent_to_processing",
  ai: "ai_use_notice",
} as const satisfies Record<LegalSlug, string>;

export type LegalDocumentKind = (typeof LEGAL_SLUG_KIND)[LegalSlug] | "contact_page" | "seller_info";

export function legalSlugForKind(kind: string): LegalSlug | null {
  const entry = Object.entries(LEGAL_SLUG_KIND).find(([, k]) => k === kind);
  return entry ? (entry[0] as LegalSlug) : null;
}

// Document titles come from the shared dictionary.
export const LEGAL_TITLE_KEYS = {
  privacy: "footer.legal.privacy",
  terms: "footer.legal.terms",
  cookies: "footer.legal.cookies",
  "privacy-choices": "footer.legal.privacyChoices",
  accessibility: "footer.legal.accessibility",
  disclaimer: "footer.legal.disclaimer",
  refunds: "footer.buyer.returns",
  subscription: "footer.legal.subscription",
  shipping: "footer.buyer.shipping",
  community: "footer.legal.community",
  consent: "consent.link.consent",
  ai: "footer.legal.ai",
} as const satisfies Record<LegalSlug, SharedMessageKey>;

// A legal text as a source hands it over. The body is plain text: paragraphs
// separated by an empty line. It is rendered as text, never as markup.
export interface LegalDocument {
  slug: LegalSlug;
  // Recorded so that a consent can point at the exact version it was given to.
  version: string;
  // False until counsel has reviewed the text; the page keeps its warning.
  reviewedByCounsel: boolean;
  body: string;
}

// Where the texts come from (Directus or files) is not decided yet. A site
// passes a source when there is one; without it every page shows only the
// title and the note.
export interface LegalDocumentSource {
  get(slug: LegalSlug, lang: Lang): Promise<LegalDocument | null>;
}
