/**
 * The authorization endpoint: checks the request, then sends the browser to the consent
 * page with the request sealed in the URL instead of issuing a code here.
 */
import type { ClientInfo } from "./clients.ts";
import type { AuthContext } from "./context.ts";
import { oauthError, params, redirect, withQuery } from "./http.ts";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Whether ``requested`` matches ``registered``; loopback redirects may use any port. */
export function redirectMatches(requested: string, registered: string): boolean {
  if (requested === registered) {
    return true;
  }
  if (!URL.canParse(requested) || !URL.canParse(registered)) {
    return false;
  }
  const a = new URL(requested);
  const b = new URL(registered);
  const loopback = LOOPBACK.has(a.hostname) && LOOPBACK.has(b.hostname);
  return (
    loopback &&
    a.protocol === b.protocol &&
    a.hostname === b.hostname &&
    a.pathname === b.pathname &&
    a.search === b.search
  );
}

/** GET or POST /authorize. */
export async function authorize(request: Request, ctx: AuthContext): Promise<Response> {
  const form = await params(request);
  const client = await ctx.clients.get(form.get("client_id") ?? "");
  if (client === null) {
    return oauthError("invalid_client", "Invalid client_id");
  }
  const explicit = form.get("redirect_uri");
  const redirectUri = pickRedirect(client, explicit);
  if (redirectUri === null) {
    return oauthError("invalid_request", "Unregistered or missing redirect_uri");
  }
  const problem = checkRequest(form, client);
  if (problem !== null) {
    const [error, description] = problem;
    const state = form.get("state");
    return redirect(withQuery(redirectUri, { error, error_description: description, state }));
  }
  const sealed = await ctx.mint.sealer.seal("request", pending(form, client, redirectUri));
  const consent = withQuery(`${ctx.baseUrl}/consent`, { request: sealed });
  return redirect(consent, { "Cache-Control": "no-store" });
}

/** The claims of an approved-to-ask request, sealed into the consent page's URL. */
function pending(form: URLSearchParams, client: ClientInfo, redirectUri: string) {
  return {
    client_id: client.client_id,
    redirect_uri: redirectUri,
    redirect_uri_provided_explicitly: form.get("redirect_uri") !== null,
    code_challenge: form.get("code_challenge"),
    state: form.get("state"),
    scopes: scopesOf(form),
    resource: form.get("resource"),
  };
}

function pickRedirect(client: ClientInfo, explicit: string | null): string | null {
  if (explicit === null) {
    return client.redirect_uris.length === 1 ? (client.redirect_uris[0] ?? null) : null;
  }
  return client.redirect_uris.some((r) => redirectMatches(explicit, r)) ? explicit : null;
}

function checkRequest(form: URLSearchParams, client: ClientInfo): [string, string] | null {
  if (form.get("response_type") !== "code") {
    return ["unsupported_response_type", "response_type must be code"];
  }
  if (!form.get("code_challenge") || form.get("code_challenge_method") !== "S256") {
    return ["invalid_request", "PKCE with code_challenge_method S256 is required"];
  }
  const resource = form.get("resource");
  if (resource !== null && !URL.canParse(resource)) {
    return ["invalid_request", "resource must be a URL"];
  }
  const allowed = client.scope?.split(" ");
  if (allowed !== undefined && scopesOf(form).some((s) => !allowed.includes(s))) {
    return ["invalid_scope", "scope not registered for this client"];
  }
  return null;
}

/** The space-separated scopes of a request, empty if none. */
export function scopesOf(form: URLSearchParams): string[] {
  return (form.get("scope") ?? "").split(" ").filter((s) => s !== "");
}
