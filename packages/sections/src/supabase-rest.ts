// A minimal PostgREST client for the server-side stores: no dependency, only
// fetch. Server-only: it reads the service-role key, so it is exported from
// "@repo/sections/server" and from nowhere else. Importing this module does no
// network call; requests are made only when a store is used.

export interface SupabaseRestConfig {
  url: string;
  serviceRoleKey: string;
  siteSlug: string;
  timeoutMs?: number;
}

export interface SupabaseRest {
  // Calls a database function by name with named parameters.
  rpc(fn: string, params: Record<string, unknown>): Promise<void>;
  // The id of this site's row in `sites`, looked up once by slug. Only a found
  // id is cached: an empty answer is an error and the next call asks again.
  siteId(): Promise<string>;
}

export const SUPABASE_REQUEST_TIMEOUT_MS = 5000;

// Messages carry the HTTP status at most: a response body can hold the data of
// the request, and the key never appears in an error.
function failure(detail: string): Error {
  return new Error(`Supabase request failed: ${detail}`);
}

export function createSupabaseRest(config: SupabaseRestConfig): SupabaseRest {
  const base = config.url.replace(/\/+$/, "");
  const timeoutMs = config.timeoutMs ?? SUPABASE_REQUEST_TIMEOUT_MS;
  let cachedSiteId: string | undefined;

  async function request(path: string, init: { method: "GET" | "POST"; body?: string }): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(`${base}${path}`, {
        method: init.method,
        headers: {
          apikey: config.serviceRoleKey,
          Authorization: `Bearer ${config.serviceRoleKey}`,
          "Content-Type": "application/json",
        },
        body: init.body,
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
    } catch {
      throw failure("network error or timeout");
    }
    if (!response.ok) throw failure(`HTTP ${response.status}`);
    return response;
  }

  return {
    async rpc(fn, params) {
      await request(`/rest/v1/rpc/${encodeURIComponent(fn)}`, { method: "POST", body: JSON.stringify(params) });
    },
    async siteId() {
      if (cachedSiteId) return cachedSiteId;
      const response = await request(`/rest/v1/sites?slug=eq.${encodeURIComponent(config.siteSlug)}&select=id`, {
        method: "GET",
      });
      let rows: unknown;
      try {
        rows = await response.json();
      } catch {
        throw failure("unreadable response");
      }
      const first: unknown = Array.isArray(rows) ? rows[0] : undefined;
      const id = typeof first === "object" && first !== null ? (first as { id?: unknown }).id : undefined;
      if (typeof id !== "string" || id === "") throw failure("site not found");
      cachedSiteId = id;
      return id;
    },
  };
}

// The three variables a store needs; any one empty means "no database here".
export function supabaseRestFromEnv(
  env: Record<string, string | undefined> = process.env,
  options: { timeoutMs?: number } = {},
): SupabaseRest | undefined {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const siteSlug = env.NEXT_PUBLIC_SITE_SLUG;
  if (!url || !serviceRoleKey || !siteSlug) return undefined;
  return createSupabaseRest({ url, serviceRoleKey, siteSlug, timeoutMs: options.timeoutMs });
}
