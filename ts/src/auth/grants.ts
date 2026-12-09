/** The two grants of the token endpoint: authorization code and refresh token. */
import type { ClientInfo } from "./clients.ts";
import type { AuthContext } from "./context.ts";
import { json, oauthError } from "./http.ts";
import { pkceMatches } from "./pkce.ts";

/** Invalid grants get 401, as the Python server (FastMCP) answers them. */
const invalidGrant = (description: string) => oauthError("invalid_grant", description, 401);

/** Trade a code for tokens; the code is single use and bound to client, redirect and PKCE. */
export async function codeGrant(form: URLSearchParams, client: ClientInfo, ctx: AuthContext) {
  const code = form.get("code") ?? "";
  const grant = await ctx.mint.open("code", code, client.client_id);
  if (grant === null) {
    return invalidGrant("authorization code does not exist or has expired");
  }
  const expected = grant.redirect_uri_provided_explicitly ? grant.redirect_uri : undefined;
  if ((form.get("redirect_uri") ?? undefined) !== expected) {
    return oauthError(
      "invalid_request",
      "redirect_uri did not match the one used when creating auth code",
    );
  }
  if (!(await pkceMatches(form.get("code_verifier") ?? "", grant.code_challenge ?? ""))) {
    return invalidGrant("incorrect code_verifier");
  }
  if (!sameResource(form, grant.resource) || !(await ctx.mint.consume("code", code))) {
    return invalidGrant("code already used or issued for another resource");
  }
  return json(await ctx.mint.issueTokens(client.client_id, grant.scopes, grant.resource));
}

/** Rotate: the old refresh token stops working as the new pair is issued. */
export async function refreshGrant(form: URLSearchParams, client: ClientInfo, ctx: AuthContext) {
  const token = form.get("refresh_token") ?? "";
  const grant = await ctx.mint.open("refresh", token, client.client_id);
  if (grant === null) {
    return invalidGrant("refresh token does not exist or has expired");
  }
  const asked = form.get("scope");
  const scopes = asked === null ? grant.scopes : asked.split(" ").filter((s) => s !== "");
  if (!scopes.every((s) => grant.scopes.includes(s))) {
    return oauthError("invalid_scope", "scope too wide");
  }
  if (!sameResource(form, grant.resource) || !(await ctx.mint.consume("refresh", token))) {
    return invalidGrant("token already used or issued for another resource");
  }
  return json(await ctx.mint.issueTokens(client.client_id, scopes, grant.resource));
}

function sameResource(form: URLSearchParams, granted: string | null): boolean {
  const asked = form.get("resource");
  return asked === null || granted === null || asked === granted;
}
