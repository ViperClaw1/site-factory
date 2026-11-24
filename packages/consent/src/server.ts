import { LOCALES } from "@repo/i18n";
import {
  createRateLimiter,
  isCrossSiteRequest,
  readBodyWithin,
  tooManyRequests,
  type RateLimitOptions,
} from "@repo/sections/server";
import { cookies } from "next/headers";
import {
  CATEGORY_PURPOSE,
  CONSENT_COOKIE,
  CONSENT_TEXT_VERSION,
  OPTIONAL_CATEGORIES,
  consentFromCookieHeader,
  hasConsentIn,
  isUuid,
  type ConsentCategory,
  type ConsentPurpose,
  type ConsentState,
  type OptionalCategory,
} from "./model";

export { consentFromCookieHeader, hasConsentIn };
export type { ConsentCategory, ConsentPurpose, ConsentState };

// One row of the future `consents` table (ADR-008, append-only). Giving and
// withdrawing a consent are the same kind of row. No IP address, no User-Agent.
export interface ConsentRecord {
  visitor_id: string;
  purpose: ConsentPurpose;
  granted: boolean;
  source: "banner";
  locale: string;
  site: string;
  // The banner text version the decision was made on. Set by the server, which
  // only accepts a decision made on the version it is serving now.
  text_version: string;
}

// Where decisions go. A site passes a store when a database is configured
// (consentStoreFromEnv()). Without it the handler answers 204 and writes
// nothing: the visitor's choice still holds, because it lives in the cookie.
export interface ConsentStore {
  record(records: readonly ConsentRecord[]): Promise<void>;
}

// Bytes. A valid decision is a few hundred bytes even with every character escaped.
const MAX_BODY_BYTES = 4_000;

function reply(status: number, body?: Record<string, unknown>): Response {
  const headers = { "Cache-Control": "no-store" };
  if (status === 204) return new Response(null, { status, headers });
  return Response.json(body ?? {}, { status, headers });
}

function isOptionalCategory(value: string): value is OptionalCategory {
  return (OPTIONAL_CATEGORIES as readonly string[]).includes(value);
}

// Route handler for POST /api/consent:
//   export const POST = createConsentHandler({ site: "site01", store });
// Body: { visitor_id, locale, text_version, decisions: { analytics: boolean, ... } }
// A decision made on another text version (a tab left open across a release)
// is refused with 409; the visitor's cookie is then out of date as well, so the
// banner asks again on the next page.
//
// Rate limit: a visitor decides once and may change their mind a few times;
// the total ceiling is high because a refused decision is a lost record (the
// cookie still holds the choice). `rateLimit: false` turns it off.
export const CONSENT_RATE_LIMIT: RateLimitOptions = { perClient: 20, total: 3000, windowMs: 10 * 60 * 1000 };

export function createConsentHandler(options: {
  site: string;
  store?: ConsentStore;
  rateLimit?: RateLimitOptions | false;
}) {
  const limiter = options.rateLimit === false ? null : createRateLimiter(options.rateLimit ?? CONSENT_RATE_LIMIT);
  return async function POST(request: Request): Promise<Response> {
    if (isCrossSiteRequest(request)) return reply(403, { status: "forbidden" });
    const limit = limiter?.check(request);
    if (limit && !limit.ok) return tooManyRequests(limit.retryAfterSeconds);

    const raw = await readBodyWithin(request, MAX_BODY_BYTES);
    if (raw === null) return reply(413, { status: "too_large" });

    let input: unknown;
    try {
      input = JSON.parse(raw);
    } catch {
      return reply(400, { status: "bad_request" });
    }
    if (typeof input !== "object" || input === null || Array.isArray(input)) return reply(400, { status: "bad_request" });
    const body = input as Record<string, unknown>;

    const decisions = body.decisions;
    if (typeof decisions !== "object" || decisions === null || Array.isArray(decisions)) {
      return reply(400, { status: "bad_request" });
    }
    if (
      !isUuid(body.visitor_id) ||
      typeof body.locale !== "string" ||
      !LOCALES.some((l) => l.code === body.locale) ||
      typeof body.text_version !== "string" ||
      body.text_version.length > 64
    ) {
      return reply(400, { status: "bad_request" });
    }

    const entries = Object.entries(decisions as Record<string, unknown>);
    if (entries.length === 0 || entries.some(([, granted]) => typeof granted !== "boolean")) {
      return reply(400, { status: "bad_request" });
    }
    const unknown = entries.map(([name]) => name).filter((name) => !isOptionalCategory(name));
    if (unknown.length > 0) return reply(422, { status: "unknown_category", categories: unknown.slice(0, 5) });

    if (body.text_version !== CONSENT_TEXT_VERSION) return reply(409, { status: "stale_version" });

    if (!options.store) return reply(204);

    const records: ConsentRecord[] = entries.map(([name, granted]) => ({
      visitor_id: body.visitor_id as string,
      purpose: CATEGORY_PURPOSE[name as OptionalCategory],
      granted: granted as boolean,
      source: "banner",
      locale: body.locale as string,
      site: options.site,
      text_version: CONSENT_TEXT_VERSION,
    }));
    try {
      await options.store.record(records);
    } catch {
      return reply(503, { status: "unavailable" });
    }
    return reply(204);
  };
}

// Decisions in force for the current request, or null if the visitor has not
// chosen (or has to choose again). Reading cookies makes the page dynamic: call
// it from route handlers and server actions, not from pages that rely on ISR.
export function getConsent(): ConsentState | null {
  const value = cookies().get(CONSENT_COOKIE)?.value;
  return consentFromCookieHeader(value === undefined ? null : `${CONSENT_COOKIE}=${value}`);
}

export function hasServerConsent(category: ConsentCategory): boolean {
  return hasConsentIn(getConsent(), category);
}

export { consentStoreFromEnv, createSupabaseConsentStore } from "./supabase-consent-store";
