import {
  CONSENT_COOKIE,
  CONSENT_ENDPOINT,
  CONSENT_MAX_AGE_SECONDS,
  CONSENT_TEXT_VERSION,
  NO_CONSENT,
  consentCookieValue,
  hasConsentIn,
  newVisitorId,
  parseConsent,
  reusableVisitorId,
  serializeConsent,
  type ConsentCategory,
  type ConsentChoices,
  type ConsentState,
} from "./model";

// Browser-side store. The server never reads the cookie while rendering a page
// (that would make every page dynamic), so the first client render matches the
// server's: "not ready yet". The real state arrives right after hydration.

export interface ConsentSnapshot {
  // False on the server and during hydration.
  ready: boolean;
  // The decisions in force; null: the visitor has not chosen, or has to choose again.
  consent: ConsentState | null;
  panelOpen: boolean;
}

const SERVER_SNAPSHOT: ConsentSnapshot = { ready: false, consent: null, panelOpen: false };

const listeners = new Set<() => void>();
let panelOpen = false;
let cachedRaw: string | null | undefined;
let cached: ConsentSnapshot = SERVER_SNAPSHOT;

function readRaw(): string | null {
  try {
    return consentCookieValue(document.cookie);
  } catch {
    return null;
  }
}

function emit(): void {
  for (const listener of listeners) listener();
}

export function getServerSnapshot(): ConsentSnapshot {
  return SERVER_SNAPSHOT;
}

export function getSnapshot(): ConsentSnapshot {
  const raw = readRaw();
  if (cached.ready && raw === cachedRaw && cached.panelOpen === panelOpen) return cached;
  const parsed = parseConsent(raw);
  cachedRaw = raw;
  cached = { ready: true, consent: parsed?.current ? parsed.state : null, panelOpen };
  return cached;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // The cookie can change in another tab.
  const onVisible = () => {
    if (document.visibilityState === "visible") listener();
  };
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    listeners.delete(listener);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

export function openConsentSettings(): void {
  panelOpen = true;
  emit();
}

export function closeConsentSettings(): void {
  panelOpen = false;
  emit();
}

// For plain code outside React: is this category allowed right now?
export function hasConsent(category: ConsentCategory): boolean {
  if (typeof document === "undefined") return category === "necessary";
  return hasConsentIn(getSnapshot().consent, category);
}

function writeCookie(state: ConsentState): void {
  const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${serializeConsent(state)}; Path=/; Max-Age=${CONSENT_MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
}

export interface SaveResult {
  // True when something that was allowed is now not.
  withdrawn: boolean;
}

// Stores the decision in the cookie (this is what takes effect) and then tells
// the server. A failed request changes nothing for the visitor.
export function saveConsent(choices: ConsentChoices, locale: string): SaveResult {
  const parsed = parseConsent(readRaw());
  const previous = parsed?.current ? parsed.state : null;
  const state: ConsentState = {
    visitorId: reusableVisitorId(parsed) ?? newVisitorId(),
    textVersion: CONSENT_TEXT_VERSION,
    decidedAt: new Date().toISOString(),
    choices: { ...NO_CONSENT, ...choices },
  };
  const before = previous?.choices ?? NO_CONSENT;
  const withdrawn = (Object.keys(before) as (keyof ConsentChoices)[]).some((k) => before[k] && !state.choices[k]);

  writeCookie(state);
  emit();

  try {
    void fetch(CONSENT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visitor_id: state.visitorId,
        locale,
        text_version: state.textVersion,
        decisions: state.choices,
      }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // the cookie is already written
  }
  return { withdrawn };
}
