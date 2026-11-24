import type { SharedMessageKey } from "./messages";

// The strings the contact form shows; the server page hands exactly these to
// the client component.
export const CONTACT_FORM_KEYS = [
  "form.contact.required.note",
  "form.contact.name.label",
  "form.contact.name.hint",
  "form.contact.name.error.empty",
  "form.contact.name.error.tooLong",
  "form.contact.email.label",
  "form.contact.email.hint",
  "form.contact.email.error.empty",
  "form.contact.email.error.invalid",
  "form.contact.subject.label",
  "form.contact.subject.hint",
  "form.contact.subject.error.empty",
  "form.contact.subject.error.tooLong",
  "form.contact.message.label",
  "form.contact.message.hint",
  "form.contact.message.error.empty",
  "form.contact.message.error.tooLong",
  "form.contact.consent.error.empty",
  "form.contact.submit",
  "form.contact.submit.busy",
  "form.contact.success.title",
  "form.contact.success.body",
  "form.contact.error.server",
  "form.contact.error.offline",
  "form.common.required",
  "consent.contact.checkbox",
  "consent.link.consent",
  "consent.link.privacy",
] as const satisfies readonly SharedMessageKey[];

export type ContactFormKey = (typeof CONTACT_FORM_KEYS)[number];
export type ContactFormMessages = Record<ContactFormKey, string>;
