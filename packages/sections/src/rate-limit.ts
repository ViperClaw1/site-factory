// Request rate limit for public form endpoints (contact, consent).
//
// Kept in the memory of the server process: each site runs as one container
// behind Traefik (ADR-009), so one process sees all of a site's requests. With
// several replicas every replica would count on its own, and the limit would
// have to move to a shared store.
//
// Two ceilings per window: one per client address and one for the endpoint as a
// whole, so that traffic spread over many addresses is still bounded. Addresses
// live only in memory and only until their window ends; nothing is written out.

export interface RateLimitOptions {
  // Requests one address may make per window.
  perClient: number;
  // Requests the endpoint accepts per window from all addresses together.
  total: number;
  windowMs: number;
  // Upper bound on the number of addresses tracked at once.
  maxClients?: number;
}

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

export interface RateLimiter {
  check(request: Request, now?: number): RateLimitResult;
}

interface Window {
  count: number;
  resetAt: number;
}

// The address Traefik saw. Traefik drops an X-Forwarded-For it does not trust
// and appends the peer address, so the last entry is the one a client cannot
// forge; anything before it is whatever the client claimed.
export function clientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    const last = parts[parts.length - 1];
    if (last) return last.toLowerCase();
  }
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real.toLowerCase();
  // No proxy in front (local run): every request shares one bucket.
  return "unknown";
}

export function createRateLimiter(options: RateLimitOptions): RateLimiter {
  const { perClient, total, windowMs } = options;
  const maxClients = options.maxClients ?? 10_000;
  const clients = new Map<string, Window>();
  let overall: Window = { count: 0, resetAt: 0 };

  function sweep(now: number) {
    for (const [key, w] of clients) if (w.resetAt <= now) clients.delete(key);
    // Still full: drop the oldest entries (Map keeps insertion order).
    while (clients.size >= maxClients) {
      const oldest = clients.keys().next().value;
      if (oldest === undefined) break;
      clients.delete(oldest);
    }
  }

  function retryAfter(w: Window, now: number): RateLimitResult {
    return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((w.resetAt - now) / 1000)) };
  }

  return {
    check(request, now = Date.now()) {
      if (overall.resetAt <= now) overall = { count: 0, resetAt: now + windowMs };
      const key = clientAddress(request);
      let w = clients.get(key);
      if (!w || w.resetAt <= now) {
        if (!w && clients.size >= maxClients) sweep(now);
        w = { count: 0, resetAt: now + windowMs };
        clients.delete(key);
        clients.set(key, w);
      }
      if (w.count >= perClient) return retryAfter(w, now);
      if (overall.count >= total) return retryAfter(overall, now);
      w.count += 1;
      overall.count += 1;
      return { ok: true };
    },
  };
}

export function tooManyRequests(retryAfterSeconds: number): Response {
  return Response.json(
    { status: "rate_limited" },
    { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(retryAfterSeconds) } },
  );
}
