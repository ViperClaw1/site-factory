"use client";

import { Link } from "@repo/i18n/client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { OPTIONAL_CATEGORIES, NO_CONSENT, hasConsentIn, type ConsentCategory, type ConsentChoices, type OptionalCategory } from "./model";
import {
  closeConsentSettings,
  getServerSnapshot,
  getSnapshot,
  openConsentSettings,
  saveConsent,
  subscribe,
  type ConsentSnapshot,
} from "./store";
import type { ConsentMessages } from "./messages";

// Theme belongs to the site; markup, order and rules belong here. Every entry
// is optional and carries Tailwind classes of the site's own theme. `button`
// is used for "accept" and "reject" alike: they must look the same.
export interface ConsentClasses {
  banner?: string;
  panel?: string;
  title?: string;
  text?: string;
  link?: string;
  // Accept all, Reject all, Save: one look.
  button?: string;
  // Manage settings, Close: secondary actions.
  buttonQuiet?: string;
  category?: string;
  categoryTitle?: string;
  status?: string;
}

export interface ConsentUIProps {
  messages: ConsentMessages;
  siteName: string;
  lang: string;
  noticeHref: string;
  choicesHref: string;
  classes?: ConsentClasses;
}

export function useConsent(): {
  // False until the browser has read the cookie (always false on the server).
  ready: boolean;
  hasConsent: (category: ConsentCategory) => boolean;
  choices: ConsentChoices;
  openSettings: () => void;
} {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return {
    ready: snapshot.ready,
    hasConsent: (category) => hasConsentIn(snapshot.consent, category),
    choices: snapshot.consent?.choices ?? NO_CONSENT,
    openSettings: openConsentSettings,
  };
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}

const CATEGORY_KEYS = {
  analytics: { title: "cookie.cat.analytics.title", desc: "cookie.cat.analytics.desc" },
  personalization: { title: "cookie.cat.personalization.title", desc: "cookie.cat.personalization.desc" },
  marketing: { title: "cookie.cat.marketing.title", desc: "cookie.cat.marketing.desc" },
} as const;

const ALL_ON: ConsentChoices = { analytics: true, personalization: true, marketing: true };

export function ConsentUI(props: ConsentUIProps) {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return (
    <>
      {snapshot.ready && !snapshot.consent && <Banner {...props} />}
      {snapshot.panelOpen && <Panel {...props} snapshot={snapshot} />}
    </>
  );
}

function Banner({ messages, siteName, lang, noticeHref, classes = {} }: ConsentUIProps) {
  const ref = useRef<HTMLDivElement>(null);

  // The banner is fixed; the page gets room below its own content so that the
  // footer stays reachable by scrolling.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const body = document.body;
    const previous = body.style.paddingBottom;
    const sync = () => {
      body.style.paddingBottom = `${element.offsetHeight}px`;
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(element);
    return () => {
      observer.disconnect();
      body.style.paddingBottom = previous;
    };
  }, []);

  return (
    <div
      ref={ref}
      role="region"
      aria-label={messages["cookie.banner.ariaLabel"]}
      className={`fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto border-t p-4 sm:p-5 ${classes.banner ?? "border-black/10 bg-white text-black shadow-lg"}`}
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 lg:flex-row lg:items-center lg:gap-8">
        <div className="min-w-0 flex-1">
          <p className={`text-base font-semibold ${classes.title ?? ""}`}>{messages["cookie.banner.title"]}</p>
          <p className={`mt-1 text-sm leading-relaxed ${classes.text ?? ""}`}>
            {fill(messages["cookie.banner.body"], { site_name: siteName })}{" "}
            <Link href={noticeHref} className={`underline underline-offset-2 ${classes.link ?? ""}`}>
              {messages["cookie.banner.noticeLink"]}
            </Link>
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button type="button" className={buttonClass(classes)} onClick={() => saveConsent(ALL_ON, lang)}>
            {messages["cookie.banner.acceptAll"]}
          </button>
          <button type="button" className={buttonClass(classes)} onClick={() => saveConsent(NO_CONSENT, lang)}>
            {messages["cookie.banner.rejectAll"]}
          </button>
          <button type="button" className={quietClass(classes)} onClick={openConsentSettings}>
            {messages["cookie.banner.choose"]}
          </button>
        </div>
      </div>
    </div>
  );
}

function buttonClass(classes: ConsentClasses): string {
  return `inline-flex min-h-11 items-center justify-center px-5 py-2 text-sm font-semibold ${classes.button ?? "rounded-md border border-black bg-black text-white"}`;
}

function quietClass(classes: ConsentClasses): string {
  return `inline-flex min-h-11 items-center justify-center px-5 py-2 text-sm font-semibold underline underline-offset-2 ${classes.buttonQuiet ?? ""}`;
}

function Panel({
  messages,
  lang,
  choicesHref,
  noticeHref,
  classes = {},
  snapshot,
}: ConsentUIProps & { snapshot: ConsentSnapshot }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [choices, setChoices] = useState<ConsentChoices>(() => ({ ...(snapshot.consent?.choices ?? NO_CONSENT) }));
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    titleRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      // Back to the control that opened the panel, when it is still there.
      const target = opener && opener.isConnected ? opener : document.querySelector<HTMLElement>("[data-consent-settings]");
      target?.focus();
    };
  }, []);

  function persist(next: ConsentChoices) {
    const { withdrawn } = saveConsent(next, lang);
    setChoices(next);
    setStatus(withdrawn ? messages["cookie.withdraw.done"] : messages["cookie.panel.saved"]);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="consent-panel-title"
      aria-describedby="consent-panel-intro"
      // Esc: the browser's own cancel is taken over so that the state stays ours.
      onCancel={(event) => {
        event.preventDefault();
        closeConsentSettings();
      }}
      className={`m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto p-0 backdrop:bg-black/60 ${classes.panel ?? "rounded-lg bg-white text-black"}`}
    >
      <div className="p-5 sm:p-7">
        <h2
          id="consent-panel-title"
          ref={titleRef}
          tabIndex={-1}
          className={`text-xl font-semibold outline-none ${classes.title ?? ""}`}
        >
          {messages["cookie.panel.title"]}
        </h2>
        <p id="consent-panel-intro" className={`mt-2 text-sm leading-relaxed ${classes.text ?? ""}`}>
          {messages["cookie.panel.intro"]}
        </p>
        <p className={`mt-2 text-sm leading-relaxed ${classes.text ?? ""}`}>{messages["cookie.withdraw.hint"]}</p>

        <ul className="mt-5 space-y-3">
          <li className={`rounded-md border p-4 ${classes.category ?? "border-black/15"}`}>
            <div className="flex items-start justify-between gap-4">
              <p id="consent-cat-necessary" className={`font-semibold ${classes.categoryTitle ?? ""}`}>
                {messages["cookie.cat.necessary.title"]}
              </p>
              <label className="flex shrink-0 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  role="switch"
                  checked
                  disabled
                  readOnly
                  aria-labelledby="consent-cat-necessary"
                  aria-describedby="consent-cat-necessary-desc"
                  className="h-5 w-5"
                />
                <span>{messages["cookie.cat.necessary.status"]}</span>
              </label>
            </div>
            <p id="consent-cat-necessary-desc" className={`mt-2 text-sm leading-relaxed ${classes.text ?? ""}`}>
              {messages["cookie.cat.necessary.desc"]}
            </p>
          </li>

          {OPTIONAL_CATEGORIES.map((category) => (
            <CategoryRow
              key={category}
              category={category}
              messages={messages}
              checked={choices[category]}
              onChange={(value) => {
                setStatus(null);
                setChoices((current) => ({ ...current, [category]: value }));
              }}
              classes={classes}
            />
          ))}
        </ul>

        <p role="status" aria-live="polite" className={`mt-4 min-h-5 text-sm font-medium ${classes.status ?? ""}`}>
          {status}
        </p>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button type="button" className={buttonClass(classes)} onClick={() => persist(choices)}>
            {messages["cookie.panel.save"]}
          </button>
          <button type="button" className={buttonClass(classes)} onClick={() => persist({ ...ALL_ON })}>
            {messages["cookie.panel.acceptAll"]}
          </button>
          <button type="button" className={buttonClass(classes)} onClick={() => persist({ ...NO_CONSENT })}>
            {messages["cookie.panel.rejectAll"]}
          </button>
          <button type="button" className={quietClass(classes)} onClick={closeConsentSettings}>
            {messages["cookie.panel.close"]}
          </button>
        </div>

        <p className={`mt-5 flex flex-wrap gap-x-5 gap-y-1 text-sm ${classes.text ?? ""}`}>
          <Link href={noticeHref} className={`underline underline-offset-2 ${classes.link ?? ""}`} onClick={closeConsentSettings}>
            {messages["cookie.banner.noticeLink"]}
          </Link>
          <Link href={choicesHref} className={`underline underline-offset-2 ${classes.link ?? ""}`} onClick={closeConsentSettings}>
            {messages["cookie.privacyChoicesLink"]}
          </Link>
        </p>
      </div>
    </dialog>
  );
}

function CategoryRow({
  category,
  messages,
  checked,
  onChange,
  classes,
}: {
  category: OptionalCategory;
  messages: ConsentMessages;
  checked: boolean;
  onChange: (value: boolean) => void;
  classes: ConsentClasses;
}) {
  const keys = CATEGORY_KEYS[category];
  return (
    <li className={`rounded-md border p-4 ${classes.category ?? "border-black/15"}`}>
      <div className="flex items-start justify-between gap-4">
        <p id={`consent-cat-${category}`} className={`font-semibold ${classes.categoryTitle ?? ""}`}>
          {messages[keys.title]}
        </p>
        <label className="flex shrink-0 items-center gap-2 text-sm">
          <input
            type="checkbox"
            role="switch"
            checked={checked}
            onChange={(event) => onChange(event.target.checked)}
            aria-labelledby={`consent-cat-${category}`}
            aria-describedby={`consent-cat-${category}-desc`}
            className="h-5 w-5"
          />
          <span>{checked ? messages["cookie.switch.on"] : messages["cookie.switch.off"]}</span>
        </label>
      </div>
      <p id={`consent-cat-${category}-desc`} className={`mt-2 text-sm leading-relaxed ${classes.text ?? ""}`}>
        {messages[keys.desc]}
      </p>
    </li>
  );
}

export function CookieSettingsButton({ label, className }: { label: string; className?: string }) {
  return (
    <button type="button" className={className} aria-haspopup="dialog" data-consent-settings="" onClick={openConsentSettings}>
      {label}
    </button>
  );
}
