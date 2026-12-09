/** Small helpers for the auth routes' requests and responses. */

const NO_STORE = { "Cache-Control": "no-store" };

/** A JSON response that caches never keep. */
export function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  const all = { "Content-Type": "application/json", ...NO_STORE, ...headers };
  return new Response(JSON.stringify(body), { status, headers: all });
}

/** An OAuth error response (RFC 6749 section 5.2). */
export function oauthError(error: string, description: string, status = 400): Response {
  return json({ error, error_description: description }, status);
}

/** A redirect to ``location``. */
export function redirect(location: string, headers: HeadersInit = {}): Response {
  return new Response(null, { status: 302, headers: { Location: location, ...headers } });
}

/** The form fields of a POST body, or of the query string for GET. */
export async function params(request: Request): Promise<URLSearchParams> {
  if (request.method === "GET") {
    return new URL(request.url).searchParams;
  }
  return new URLSearchParams(await request.text());
}

/** The value of the request cookie ``name``, or the empty string. */
export function cookie(request: Request, name: string): string {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) {
      return value.join("=");
    }
  }
  return "";
}

/** The token of a ``Bearer`` authorization header, or the empty string. */
export function bearer(request: Request): string {
  const [scheme = "", ...rest] = (request.headers.get("Authorization") ?? "").split(" ");
  return scheme.toLowerCase() === "bearer" ? rest.join(" ") : "";
}

/** ``url`` with ``query`` added to its query string. */
export function withQuery(url: string, query: Record<string, string | null | undefined>): string {
  const target = new URL(url);
  for (const [key, value] of Object.entries(query)) {
    if (value !== null && value !== undefined) {
      target.searchParams.append(key, value);
    }
  }
  return target.href;
}
