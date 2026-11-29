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

// Bytes, not characters. The longest valid request (every field at its limit,
// every character escaped as \uXXXX) is about 33 KB.
export const MAX_BODY_BYTES = 64 * 1024;

// Reads the body as text, or returns null once it is larger than `limit` bytes.
// A declared Content-Length over the limit is refused before anything is read;
// a body without one (chunked) is read only until it passes the limit.
// Shared by the public form endpoints (contact here, consent in @repo/consent).
export async function readBodyWithin(request: Request, limit: number): Promise<string | null> {
  const declared = request.headers.get("content-length");
  if (declared !== null && Number(declared) > limit) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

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

    const raw = await readBodyWithin(request, MAX_BODY_BYTES);
    if (raw === null) return reply(413, { status: "too_large" });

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
