// Refuses form posts that a browser sends from another site.
//
// A browser always adds `Origin` to a cross-origin POST, and modern browsers add
// `Sec-Fetch-Site` as well. A request whose origin is not this site's own host
// is refused; a request without either header (curl, a server, a test) passes,
// because this check stops other sites from submitting forms in a visitor's
// browser, not scripted traffic. Scripted traffic needs a rate limit.
//
// The host is compared, not the full origin: behind a reverse proxy that ends
// TLS the request URL says http while the browser says https.
function ownHosts(request: Request): string[] {
  const hosts: string[] = [];
  const forwarded = request.headers.get("x-forwarded-host");
  if (forwarded) hosts.push(...forwarded.split(",").map((h) => h.trim().toLowerCase()));
  const host = request.headers.get("host");
  if (host) hosts.push(host.trim().toLowerCase());
  try {
    hosts.push(new URL(request.url).host.toLowerCase());
  } catch {
    // a relative or malformed URL adds nothing
  }
  return hosts.filter(Boolean);
}

export function isCrossSiteRequest(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = request.headers.get("origin");
  if (origin === null) return false;
  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    // "null" (sandboxed frame, file://) or garbage
    return true;
  }
  return !ownHosts(request).includes(originHost);
}
