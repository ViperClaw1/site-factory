// Switches of the shared sections. Every one defaults to off.
//
// NEXT_PUBLIC_ names are inlined when the site is built, so a Docker build has
// to pass them as build arguments (see the Dockerfile of each site).
//
//   NEXT_PUBLIC_PUBLIC_LAUNCH         "true" or "1": legal links in the footer
//                                     and publication of legal texts.
//   NEXT_PUBLIC_SELLER_INFO_ENABLED   "true" or "1": seller details in the
//                                     footer and on the contact page. Needs
//                                     NEXT_PUBLIC_SELLER_LEGAL_NAME as well.
//   NEXT_PUBLIC_SELLER_LEGAL_NAME / _ADDRESS / _EMAIL   the details.
//   NEXT_PUBLIC_APP_VERSION           deployed commit, shown in the footer.

export interface SellerInfo {
  legalName: string;
  address: string | null;
  email: string | null;
}

export interface SectionsConfig {
  publicLaunch: boolean;
  seller: SellerInfo | null;
  version: string;
}

function isOn(value: string | undefined): boolean {
  const normalized = value?.trim().toLowerCase();
  return normalized === "1" || normalized === "true";
}

function text(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

// Literal `process.env.NEXT_PUBLIC_*` reads: the bundler can only inline them
// in this form.
export function readSectionsConfig(): SectionsConfig {
  const legalName = text(process.env.NEXT_PUBLIC_SELLER_LEGAL_NAME);
  const seller: SellerInfo | null =
    isOn(process.env.NEXT_PUBLIC_SELLER_INFO_ENABLED) && legalName
      ? {
          legalName,
          address: text(process.env.NEXT_PUBLIC_SELLER_ADDRESS),
          email: text(process.env.NEXT_PUBLIC_SELLER_EMAIL),
        }
      : null;

  return {
    publicLaunch: isOn(process.env.NEXT_PUBLIC_PUBLIC_LAUNCH),
    seller,
    version: (text(process.env.NEXT_PUBLIC_APP_VERSION) ?? "dev").slice(0, 7),
  };
}
