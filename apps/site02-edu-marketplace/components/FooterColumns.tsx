import type { Lang } from "@repo/i18n";
import { Link } from "@repo/i18n/client";
import { dictionaries } from "@/lib/i18n/dictionaries";

// Only entries that lead somewhere. The dictionary lists four links per column;
// the ones without a page of their own (and the whole support column, which is
// now the shared customer-service block) are not shown.
// Index-aligned with dictionaries[lang].footer.cols[column].links[link].
const COLUMNS: { column: number; link: number; href: string }[] = [
  { column: 0, link: 0, href: "/courses" },
  { column: 1, link: 1, href: "/#instructors" },
];

const HEADING = "font-heading text-sm font-bold text-white";
const LINK = "text-muted transition hover:text-white";

// This site's own footer columns, passed to the shared footer as a slot.
export function FooterColumns({ lang }: { lang: Lang }) {
  const cols = dictionaries[lang].footer.cols;
  const columns = [...new Set(COLUMNS.map((entry) => entry.column))];

  return (
    <>
      {columns.map((columnIndex) => {
        const column = cols[columnIndex];
        if (!column) return null;
        return (
          <div key={columnIndex}>
            <p className={HEADING}>{column.title}</p>
            <ul className="mt-4 space-y-3">
              {COLUMNS.filter((entry) => entry.column === columnIndex).map((entry) => (
                <li key={entry.href}>
                  <Link href={entry.href} className={LINK}>
                    {column.links[entry.link]}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </>
  );
}
