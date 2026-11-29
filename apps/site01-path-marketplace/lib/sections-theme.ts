import { buttonClass } from "@/components/buttons";
import type { ConsentClasses } from "@repo/consent";
import type { ContactPageClasses, FooterClasses, LegalPageClasses } from "@repo/sections";

// Path Kids theme for the shared sections (@repo/sections): the markup is
// shared, these classes are this site's colours and type.

export const footerClasses: FooterClasses = {
  root: "mt-10 bg-cream",
  main: "py-14 sm:grid-cols-2 lg:grid-cols-4",
  shared: "border-t border-black/5 py-10",
  heading: "eyebrow text-ink",
  link: "text-sm text-black/55 transition-colors hover:text-pink",
  text: "text-xs text-black/55",
  divider: "border-black/5",
  languageActive: "ring-2 ring-pink",
  languageIdle: "opacity-80 hover:opacity-100",
};

export const legalClasses: LegalPageClasses = {
  title: "font-display text-3xl text-ink sm:text-4xl",
  note: "mt-6 leading-relaxed text-black/65",
  meta: "mt-6 text-sm text-black/55",
  body: "leading-relaxed text-black/75",
};

export const contactClasses: ContactPageClasses = {
  title: "font-display text-3xl text-ink sm:text-4xl",
  seller: "mt-6 text-sm text-black/65",
  sellerHeading: "eyebrow text-ink",
  form: {
    form: "mt-8 space-y-6",
    note: "text-xs text-black/55",
    field: "",
    label: "eyebrow text-ink",
    hint: "mt-1 text-xs text-black/55",
    input:
      "mt-2 w-full border-2 border-black/15 bg-white px-4 py-3 text-sm outline-none focus:border-pink aria-[invalid=true]:border-pink",
    error: "mt-1.5 text-sm font-medium text-pink-dark",
    consentRow: "flex items-start gap-3 text-sm text-black/70",
    checkbox: "mt-1 h-4 w-4 shrink-0 accent-[#FF2D55]",
    link: "underline underline-offset-2 hover:text-pink",
    button: buttonClass("primary", "lg"),
    alert: "border-2 border-pink bg-pink-soft p-4 text-sm text-ink",
    success: "mt-8 border-2 border-ink p-4 text-sm",
  },
};

// Cookie banner and settings panel (@repo/consent). Accept and reject share
// one look: `button`.
export const consentClasses: ConsentClasses = {
  banner: "border-ink bg-white text-ink shadow-[0_-6px_24px_rgba(0,0,0,0.15)] border-t-2",
  panel: "border-2 border-ink bg-white text-ink",
  title: "font-display text-ink",
  text: "text-black/70",
  link: "hover:text-pink",
  button: "border-2 border-ink bg-white text-ink transition-colors hover:bg-ink hover:text-white",
  buttonQuiet: "text-ink transition-colors hover:text-pink",
  category: "border-black/15",
  status: "text-ink",
};
