import { Link } from "@repo/i18n/client";
import type { Lang } from "@repo/i18n";
import { dictionaries, type MessageKey } from "@/lib/i18n/dictionaries";
import { placeholderCharacters } from "@/lib/placeholders";
import { NewsletterForm } from "./NewsletterForm";

const SHOP_LINKS: { key: MessageKey; href: string }[] = [
  { key: "footer.newArrivals", href: "/shop?sort=newest" },
  { key: "tile.blindBoxes", href: "/shop/collectible_toys" },
  { key: "tile.figures", href: "/shop/figures" },
  { key: "tile.megaFigures", href: "/shop/figures" },
  { key: "tile.digital", href: "/shop/designs" },
  { key: "footer.giftCards", href: "/shop/merch" },
];

// Static IP list (the footer lives in the root layout, outside any data fetch).
const CHARACTERS = placeholderCharacters();

const HEADING = "eyebrow mb-4 text-ink";
const LINK = "text-sm text-black/55 transition-colors hover:text-pink";

// This site's own footer columns, passed to the shared footer as a slot:
// shop, characters and the newsletter form. The legal, customer-service,
// seller, version and language blocks come from @repo/sections.
export function FooterColumns({ lang }: { lang: Lang }) {
  const tt = (key: MessageKey) => dictionaries[lang][key] ?? dictionaries.en[key];

  return (
    <>
      <div>
        <p className={HEADING}>{tt("footer.shop")}</p>
        <ul className="space-y-2.5">
          {SHOP_LINKS.map((link) => (
            <li key={link.key}>
              <Link href={link.href} className={LINK}>
                {tt(link.key)}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <p className={HEADING}>{tt("footer.characters")}</p>
        <ul className="space-y-2.5">
          {CHARACTERS.map((character) => (
            <li key={character.slug}>
              <Link href={`/characters/${character.slug}`} className={LINK}>
                {character.name}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <p className={HEADING}>{tt("footer.newsletter")}</p>
        <p className="text-sm text-black/55">{tt("footer.newsletterBody")}</p>
        <NewsletterForm />
      </div>
    </>
  );
}
