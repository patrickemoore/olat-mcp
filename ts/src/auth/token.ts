/** The token endpoint (RFC 6749 section 3.2) and token revocation (RFC 7009). */
import { authenticate } from "./client-auth.ts";
import type { AuthContext } from "./context.ts";
import { codeGrant, refreshGrant } from "./grants.ts";
import { json, oauthError, params } from "./http.ts";

/** POST /token. */
export async function token(request: Request, ctx: AuthContext): Promise<Response> {
  const form = await params(request);
  const client = await authenticate(request, form, ctx);
  if (client instanceof Response) {
    return client;
  }
  const type = form.get("grant_type");
  if (type === "authorization_code") {
    return codeGrant(form, client, ctx);
  }
  if (type === "refresh_token") {
    return refreshGrant(form, client, ctx);
  }
  return oauthError(
    "unsupported_grant_type",
    "grant_type must be authorization_code or refresh_token",
  );
}

/** POST /revoke: marks an access or refresh token of this client used; always 200. */
export async function revoke(request: Request, ctx: AuthContext): Promise<Response> {
  const form = await params(request);
  const client = await authenticate(request, form, ctx);
  if (client instanceof Response) {
    return client;
  }
  const value = form.get("token") ?? "";
  for (const kind of ["access", "refresh"] as const) {
    if ((await ctx.mint.open(kind, value, client.client_id)) !== null) {
      await ctx.mint.consume(kind, value);
    }
  }
  return json({});
}
