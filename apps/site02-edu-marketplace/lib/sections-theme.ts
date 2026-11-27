import type { ConsentClasses } from "@repo/consent";
import type { ContactPageClasses, FooterClasses, LegalPageClasses } from "@repo/sections";

// Path.courses theme for the shared sections (@repo/sections): the markup is
// shared, these classes are this site's colours and type.

export const footerClasses: FooterClasses = {
  root: "border-t border-white/10 bg-canvas pt-16 text-sm",
  main: "pb-12 lg:grid-cols-[1.4fr_repeat(2,1fr)]",
  shared: "border-t border-white/10 py-10",
  heading: "font-heading text-sm font-bold text-white",
  link: "text-muted transition hover:text-white",
  text: "text-white/50",
  divider: "border-white/10",
  languageActive: "bg-white/10 ring-1 ring-brand/60",
  languageIdle: "opacity-60 hover:opacity-100",
  flag: "ring-1 ring-white/15",
};

export const legalClasses: LegalPageClasses = {
  title: "font-heading text-3xl font-extrabold sm:text-4xl",
  note: "mt-4 max-w-xl text-white/70",
  meta: "mt-6 text-sm text-white/50",
  body: "text-white/80",
};

export const contactClasses: ContactPageClasses = {
  title: "font-heading text-3xl font-extrabold sm:text-4xl",
  seller: "mt-4 text-sm text-white/70",
  sellerHeading: "font-heading text-sm font-bold text-white",
  form: {
    form: "mt-8 space-y-5",
    note: "text-xs text-white/50",
    field: "",
    label: "mb-1 block text-sm font-medium text-white/80",
    hint: "mb-2 text-xs text-white/50",
    input:
      "w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-brand aria-[invalid=true]:border-red-400",
    error: "mt-1.5 text-sm font-medium text-red-400",
    consentRow: "flex items-start gap-3 text-sm text-white/70",
    checkbox: "mt-1 h-4 w-4 shrink-0 accent-[#FFDD2D]",
    link: "font-medium text-brand underline underline-offset-2 hover:no-underline",
    button:
      "h-12 w-full rounded-full bg-brand text-sm font-bold text-ink transition hover:bg-brand-dark disabled:opacity-60 sm:w-auto sm:px-10",
    alert: "rounded-xl border border-red-400/60 bg-red-400/10 p-4 text-sm text-white",
    success: "mt-8 rounded-xl border border-white/10 p-4 text-sm",
  },
};

// Cookie banner and settings panel (@repo/consent). Accept and reject share
// one look: `button`.
export const consentClasses: ConsentClasses = {
  banner: "border-white/15 bg-surface text-white shadow-[0_-8px_32px_rgba(0,0,0,0.35)]",
  panel: "border border-white/15 bg-surface text-white",
  title: "font-heading",
  text: "text-white/75",
  link: "text-brand hover:no-underline",
  button: "rounded-full border border-white/30 bg-white/10 text-white transition hover:bg-white/20",
  buttonQuiet: "rounded-full text-white/80 transition hover:text-white",
  category: "border-white/15",
  status: "text-white",
};
