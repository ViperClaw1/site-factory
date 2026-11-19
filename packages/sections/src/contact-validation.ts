import type { SharedMessageKey } from "./messages";

// Used by the form in the browser and by the route handler on the server, so
// the two cannot disagree.

export const CONTACT_FIELDS = ["name", "email", "subject", "message", "consent"] as const;
export type ContactField = (typeof CONTACT_FIELDS)[number];

export const CONTACT_LIMITS = { name: 100, email: 254, subject: 150, message: 5000 } as const;

export interface ContactSubmission {
  name: string;
  email: string;
  subject: string;
  message: string;
  consent: boolean;
}

export type ContactErrorCode = "empty" | "tooLong" | "invalid";
export type ContactErrors = Partial<Record<ContactField, ContactErrorCode>>;

// A deliberately loose shape check: something@something.tld. The address is
// confirmed by the reply, not by a stricter pattern.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Control characters other than tab and newline never belong in a message.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

export function validateContact(
  input: Partial<Record<ContactField, unknown>>,
): { ok: true; value: ContactSubmission } | { ok: false; errors: ContactErrors } {
  const errors: ContactErrors = {};
  const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");

  const name = str(input.name);
  const email = str(input.email);
  const subject = str(input.subject);
  const message = str(input.message);

  if (!name) errors.name = "empty";
  else if (name.length > CONTACT_LIMITS.name) errors.name = "tooLong";
  else if (CONTROL.test(name)) errors.name = "invalid";

  if (!email) errors.email = "empty";
  else if (email.length > CONTACT_LIMITS.email || !EMAIL.test(email) || CONTROL.test(email)) errors.email = "invalid";

  if (!subject) errors.subject = "empty";
  else if (subject.length > CONTACT_LIMITS.subject) errors.subject = "tooLong";
  else if (CONTROL.test(subject)) errors.subject = "invalid";

  if (!message) errors.message = "empty";
  else if (message.length > CONTACT_LIMITS.message) errors.message = "tooLong";
  else if (CONTROL.test(message)) errors.message = "invalid";

  if (input.consent !== true) errors.consent = "empty";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { name, email, subject, message, consent: true } };
}

// "invalid" on name, subject or message (control characters) reads as an empty field.
export function errorKey(field: ContactField, code: ContactErrorCode): SharedMessageKey {
  switch (field) {
    case "name":
      return code === "tooLong" ? "form.contact.name.error.tooLong" : "form.contact.name.error.empty";
    case "email":
      return code === "empty" ? "form.contact.email.error.empty" : "form.contact.email.error.invalid";
    case "subject":
      return code === "tooLong" ? "form.contact.subject.error.tooLong" : "form.contact.subject.error.empty";
    case "message":
      return code === "tooLong" ? "form.contact.message.error.tooLong" : "form.contact.message.error.empty";
    case "consent":
      return "form.contact.consent.error.empty";
  }
}
