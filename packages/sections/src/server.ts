import { LOCALES } from "@repo/i18n";
import { validateContact, type ContactSubmission } from "./contact-validation";
import { createRateLimiter, tooManyRequests, type RateLimitOptions } from "./rate-limit";
import { isCrossSiteRequest } from "./request-guard";

export type { ContactSubmission };
export { isCrossSiteRequest };
export { clientAddress, createRateLimiter, tooManyRequests } from "./rate-limit";
export type { RateLimiter, RateLimitOptions, RateLimitResult } from "./rate-limit";

// Where a validated request goes. A site passes a store here and the handler
// answers 201 { status: "saved" } after it resolves. Without a store (or when
// it fails) the handler refuses with 503 instead of pretending that something
// was saved. contactStoreFromEnv() builds the database-backed store.
export interface ContactStore {
  save(submission: ContactSubmission, context?: ContactContext): Promise<void>;
}

// What the handler knows about the request besides the form fields.
// `locale` is a code from LOCALES (checked by the handler) or absent when the
// client did not send one.
export interface ContactContext {
  locale?: string;
}

const MAX_BODY_CHARS = 32_000;

function reply(status: number, body: Record<string, unknown>): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

// A person writes a few messages at most; anything beyond is a script.
export const CONTACT_RATE_LIMIT: RateLimitOptions = { perClient: 5, total: 100, windowMs: 10 * 60 * 1000 };

// Route handler for POST /api/contact: `export const POST = createContactHandler();`
// Every request that passes the origin check counts towards the limit, valid or
// not. `rateLimit: false` turns the limit off (tests, a limit in front).
export function createContactHandler(options: { store?: ContactStore; rateLimit?: RateLimitOptions | false } = {}) {
  const limiter = options.rateLimit === false ? null : createRateLimiter(options.rateLimit ?? CONTACT_RATE_LIMIT);
  return async function POST(request: Request): Promise<Response> {
    if (isCrossSiteRequest(request)) return reply(403, { status: "forbidden" });
    const limit = limiter?.check(request);
    if (limit && !limit.ok) return tooManyRequests(limit.retryAfterSeconds);

    const raw = await request.text();
    if (raw.length > MAX_BODY_CHARS) return reply(413, { status: "too_large" });

    let input: unknown;
    try {
      input = JSON.parse(raw);
    } catch {
      return reply(400, { status: "bad_request" });
    }
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      return reply(400, { status: "bad_request" });
    }

    // Optional language of the page the form was sent from. An unknown code is
    // refused rather than dropped: the database column references `languages`.
    const locale = (input as Record<string, unknown>).locale;
    if (locale !== undefined && !(typeof locale === "string" && LOCALES.some((l) => l.code === locale))) {
      return reply(400, { status: "bad_request" });
    }

    const checked = validateContact(input as Record<string, unknown>);
    if (!checked.ok) return reply(422, { status: "invalid", errors: checked.errors });

    if (!options.store) return reply(503, { status: "unavailable" });

    try {
      await options.store.save(checked.value, { locale: locale as string | undefined });
    } catch {
      return reply(503, { status: "unavailable" });
    }
    return reply(201, { status: "saved" });
  };
}
export { createSupabaseRest, supabaseRestFromEnv } from "./supabase-rest";
export type { SupabaseRest, SupabaseRestConfig } from "./supabase-rest";
export { contactStoreFromEnv, createSupabaseContactStore } from "./supabase-contact-store";
