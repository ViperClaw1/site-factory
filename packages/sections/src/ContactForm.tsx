"use client";

import { Link } from "@repo/i18n/client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  CONTACT_FIELDS,
  CONTACT_LIMITS,
  errorKey,
  validateContact,
  type ContactErrors,
  type ContactField,
} from "./contact-validation";
import type { ContactFormMessages } from "./contact-keys";
import { fill, fillNodes } from "./format";
import { legalPath } from "./legal";

export interface ContactFormClasses {
  form?: string;
  field?: string;
  label?: string;
  hint?: string;
  input?: string;
  error?: string;
  consentRow?: string;
  checkbox?: string;
  link?: string;
  button?: string;
  alert?: string;
  success?: string;
  note?: string;
}

interface ContactFormProps {
  messages: ContactFormMessages;
  siteName: string;
  // Where the form is posted. The route handler answers 422 with { errors } for
  // a bad field and 201 { status: "saved" } only once the request has really
  // been stored; any other answer is shown as a refusal, never as success.
  endpoint?: string;
  // Language of the page; sent with the request and stored with the inquiry.
  locale?: string;
  classes?: ContactFormClasses;
}

type Status = "idle" | "sending" | "refused" | "offline" | "saved";
type TextField = Exclude<ContactField, "consent">;

const EMPTY = { name: "", email: "", subject: "", message: "", consent: false };

const MAX_BY_FIELD: Partial<Record<ContactField, number>> = {
  name: CONTACT_LIMITS.name,
  subject: CONTACT_LIMITS.subject,
  message: CONTACT_LIMITS.message,
};

export function ContactForm({ messages, siteName, endpoint = "/api/contact", locale, classes = {} }: ContactFormProps) {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [status, setStatus] = useState<Status>("idle");
  const [savedEmail, setSavedEmail] = useState("");
  const alertRef = useRef<HTMLDivElement>(null);

  // A refusal is announced and takes the focus, so a keyboard user lands on it.
  useEffect(() => {
    if (status === "refused" || status === "offline") alertRef.current?.focus();
  }, [status]);

  function errorText(field: ContactField): string | null {
    const code = errors[field];
    if (!code) return null;
    // errorKey only returns keys that are part of the form's own strings.
    const key = errorKey(field, code) as keyof ContactFormMessages;
    return fill(messages[key], { max: MAX_BY_FIELD[field] ?? 0 });
  }

  function focusFirst(found: ContactErrors) {
    const first = CONTACT_FIELDS.find((field) => found[field]);
    if (first) document.getElementById(`contact-${first}`)?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;

    const checked = validateContact(values);
    if (!checked.ok) {
      setErrors(checked.errors);
      setStatus("idle");
      focusFirst(checked.errors);
      return;
    }

    setErrors({});
    setStatus("sending");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(locale ? { ...checked.value, locale } : checked.value),
      });
      const body: { status?: string; errors?: ContactErrors } = await response.json().catch(() => ({}));

      if (response.status === 422 && body.errors) {
        setErrors(body.errors);
        setStatus("idle");
        focusFirst(body.errors);
        return;
      }
      if (response.status === 201 && body.status === "saved") {
        setSavedEmail(checked.value.email);
        setStatus("saved");
        return;
      }
      setStatus("refused");
    } catch {
      setStatus("offline");
    }
  }

  if (status === "saved") {
    return (
      <div role="status" className={classes.success}>
        <p className="font-semibold">{messages["form.contact.success.title"]}</p>
        <p>{fill(messages["form.contact.success.body"], { email: savedEmail })}</p>
      </div>
    );
  }

  function renderField(name: TextField, multiline = false) {
    const id = `contact-${name}`;
    const error = errorText(name);
    const common = {
      id,
      name,
      required: true,
      value: values[name],
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? `${id}-hint ${id}-error` : `${id}-hint`,
      className: classes.input,
    } as const;
    const set = (value: string) => setValues((current) => ({ ...current, [name]: value }));

    return (
      <div className={classes.field}>
        <label htmlFor={id} className={classes.label}>
          {messages[`form.contact.${name}.label` as keyof ContactFormMessages]}
          <span aria-hidden="true"> *</span>
          <span className="sr-only"> ({messages["form.common.required"]})</span>
        </label>
        <p id={`${id}-hint`} className={classes.hint}>
          {messages[`form.contact.${name}.hint` as keyof ContactFormMessages]}
        </p>
        {multiline ? (
          <textarea {...common} rows={6} onChange={(event) => set(event.target.value)} />
        ) : (
          <input
            {...common}
            type={name === "email" ? "email" : "text"}
            autoComplete={name === "email" ? "email" : name === "name" ? "name" : "off"}
            onChange={(event) => set(event.target.value)}
          />
        )}
        {error && (
          <p id={`${id}-error`} className={classes.error}>
            {error}
          </p>
        )}
      </div>
    );
  }

  const consentError = errorText("consent");
  const refusalKey = status === "offline" ? "form.contact.error.offline" : "form.contact.error.server";

  return (
    <form onSubmit={handleSubmit} noValidate className={classes.form} aria-busy={status === "sending"}>
      <p className={classes.note}>{messages["form.contact.required.note"]}</p>

      {renderField("name")}
      {renderField("email")}
      {renderField("subject")}
      {renderField("message", true)}

      <div className={classes.field}>
        <div className={classes.consentRow}>
          <input
            id="contact-consent"
            name="consent"
            type="checkbox"
            required
            checked={values.consent}
            aria-invalid={consentError ? true : undefined}
            aria-describedby={consentError ? "contact-consent-error" : undefined}
            className={classes.checkbox}
            onChange={(event) => setValues((current) => ({ ...current, consent: event.target.checked }))}
          />
          <label htmlFor="contact-consent">
            {fillNodes(messages["consent.contact.checkbox"], {
              site_name: siteName,
              consent_link: (
                <Link href={legalPath("consent")} target="_blank" rel="noopener" className={classes.link}>
                  {messages["consent.link.consent"]}
                </Link>
              ),
              privacy_link: (
                <Link href={legalPath("privacy")} target="_blank" rel="noopener" className={classes.link}>
                  {messages["consent.link.privacy"]}
                </Link>
              ),
            })}
          </label>
        </div>
        {consentError && (
          <p id="contact-consent-error" className={classes.error}>
            {consentError}
          </p>
        )}
      </div>

      {(status === "refused" || status === "offline") && (
        <div ref={alertRef} role="alert" tabIndex={-1} className={classes.alert}>
          {messages[refusalKey]}
        </div>
      )}

      <button type="submit" disabled={status === "sending"} className={classes.button}>
        {status === "sending" ? messages["form.contact.submit.busy"] : messages["form.contact.submit"]}
      </button>
    </form>
  );
}
