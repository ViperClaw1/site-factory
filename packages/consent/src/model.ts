// Pure model of the consent cookie. No DOM, no Next: the browser store, the
// server reader and the handler all use these functions.

// Categories of the banner. "necessary" is always on and is never stored.
export const OPTIONAL_CATEGORIES = ["analytics", "personalization", "marketing"] as const;
export type OptionalCategory = (typeof OPTIONAL_CATEGORIES)[number];
export type ConsentCategory = "necessary" | OptionalCategory;

export type ConsentChoices = Record<OptionalCategory, boolean>;

export const NO_CONSENT: Readonly<ConsentChoices> = Object.freeze({
  analytics: false,
  personalization: false,
  marketing: false,
});

// Purposes of the future `consents` table (ADR-008). The banner category
// "marketing" maps to marketing_email; marketing_sms is never set by the banner.
export const CONSENT_PURPOSES = ["analytics", "marketing_email", "marketing_sms", "personalization"] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

export const CATEGORY_PURPOSE = {
  analytics: "analytics",
  personalization: "personalization",
  marketing: "marketing_email",
} as const satisfies Record<OptionalCategory, ConsentPurpose>;

// Bump when the banner wording or the set of categories changes: everyone is
// asked again. `pnpm lint` checks consent-text.lock.json (fingerprint of the texts and
// categories); after bumping, run `pnpm --filter @repo/consent consent-text:update`.
export const CONSENT_TEXT_VERSION = "2026-11-19";

export const CONSENT_COOKIE = "pk_consent";
// 365 days: not more than 12 months.
export const CONSENT_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;
const MAX_AGE_MS = CONSENT_MAX_AGE_SECONDS * 1000;

export const CONSENT_ENDPOINT = "/api/consent";

export interface ConsentState {
  visitorId: string;
  textVersion: string;
  decidedAt: string;
  choices: ConsentChoices;
}

interface StoredConsent {
  id: string;
  v: string;
  at: string;
  c: Record<string, unknown>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export function serializeConsent(state: ConsentState): string {
  const stored: StoredConsent = { id: state.visitorId, v: state.textVersion, at: state.decidedAt, c: { ...state.choices } };
  return encodeURIComponent(JSON.stringify(stored));
}

function safeDecode(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

function decode(raw: string): unknown {
  for (const candidate of [raw, safeDecode(raw)]) {
    if (candidate === null) continue;
    try {
      return JSON.parse(candidate);
    } catch {
      // try the next form
    }
  }
  return null;
}

export interface ParsedConsent {
  state: ConsentState;
  // False when it must not be used: another text version or older than 12 months.
  current: boolean;
}

// Anything that is not a well-formed consent cookie gives null; never throws.
export function parseConsent(raw: string | null | undefined, now: number = Date.now()): ParsedConsent | null {
  if (!raw) return null;
  const value = decode(raw);
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { id, v, at, c } = value as Record<string, unknown>;
  if (!isUuid(id) || typeof v !== "string" || v.length > 64 || typeof at !== "string") return null;
  const decidedMs = Date.parse(at);
  if (Number.isNaN(decidedMs)) return null;
  if (typeof c !== "object" || c === null || Array.isArray(c)) return null;
  const choices = {} as ConsentChoices;
  for (const category of OPTIONAL_CATEGORIES) {
    const flag = (c as Record<string, unknown>)[category];
    if (typeof flag !== "boolean") return null;
    choices[category] = flag;
  }
  const age = now - decidedMs;
  const current = v === CONSENT_TEXT_VERSION && age <= MAX_AGE_MS && age >= -24 * 60 * 60 * 1000;
  return { state: { visitorId: id, textVersion: v, decidedAt: at, choices }, current };
}

// Value of the consent cookie in a `Cookie` header or `document.cookie`.
export function consentCookieValue(cookieHeader: string | null | undefined): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === CONSENT_COOKIE) return part.slice(eq + 1).trim();
  }
  return null;
}

// The decisions in force, or null when the visitor has to be asked.
export function consentFromCookieHeader(cookieHeader: string | null | undefined, now?: number): ConsentState | null {
  const parsed = parseConsent(consentCookieValue(cookieHeader), now);
  return parsed?.current ? parsed.state : null;
}

export function hasConsentIn(state: ConsentState | null, category: ConsentCategory): boolean {
  if (category === "necessary") return true;
  return state?.choices[category] === true;
}

// The id of a previous decision may carry over to a new one unless it is expired.
export function reusableVisitorId(parsed: ParsedConsent | null, now: number = Date.now()): string | null {
  if (!parsed) return null;
  return now - Date.parse(parsed.state.decidedAt) <= MAX_AGE_MS ? parsed.state.visitorId : null;
}

export function newVisitorId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const bytes = new Uint8Array(16);
  c.getRandomValues(bytes);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
