import type { SellerInfo as Seller } from "./config";

// Seller details. Rendered only when the site has them (see config.ts); the
// callers pass null otherwise and nothing appears.
export function SellerInfo({
  seller,
  heading,
  className,
  headingClassName,
  as: Heading = "p",
}: {
  seller: Seller | null;
  heading: string;
  className?: string;
  headingClassName?: string;
  as?: "p" | "h2" | "h3";
}) {
  if (!seller) return null;
  return (
    <div className={className} data-testid="seller-info">
      <Heading className={headingClassName}>{heading}</Heading>
      <address className="not-italic">
        <span className="block">{seller.legalName}</span>
        {seller.address && <span className="block whitespace-pre-line">{seller.address}</span>}
        {seller.email && (
          <a href={`mailto:${seller.email}`} className="block underline-offset-2 hover:underline">
            {seller.email}
          </a>
        )}
      </address>
    </div>
  );
}
