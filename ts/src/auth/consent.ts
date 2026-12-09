/** The consent step: every authorization waits here for the owner code. */
import type { AuthContext } from "./context.ts";
import { params, redirect, withQuery } from "./http.ts";
import { consentPage, errorPage } from "./page.ts";
import { remembered } from "./pairing.ts";
import type { Claims } from "./seal.ts";

export const EXPIRED = "This sign-in link has expired or is not valid. Start again from your app.";
export const WRONG = "That owner code is not right.";
export const LOCKED = "Too many wrong owner codes. Try again in 15 minutes.";

interface Pending {
  claims: Claims & { redirect_uri: string; state: string | null };
  name: string;
}

/** GET /consent: the page for the sealed request in the query string. */
export async function showConsent(request: Request, ctx: AuthContext): Promise<Response> {
  const sealed = new URL(request.url).searchParams.get("request") ?? "";
  const found = await open(ctx, sealed);
  if (found === null) {
    return errorPage(EXPIRED);
  }
  const owner = await remembered(ctx, request);
  return page(sealed, found, { owner });
}

/** POST /consent: back to the client with a code if the owner code is right. */
export async function submitConsent(request: Request, ctx: AuthContext): Promise<Response> {
  const form = await params(request);
  const sealed = form.get("request") ?? "";
  const found = await open(ctx, sealed);
  if (found === null) {
    return errorPage(EXPIRED);
  }
  const owner = await remembered(ctx, request);
  const verdict = owner ? "ok" : await ctx.check.check(form.get("owner_code") ?? "");
  if (verdict === "locked") {
    return page(sealed, found, { error: LOCKED, status: 429 });
  }
  if (verdict === "wrong") {
    return page(sealed, found, { error: WRONG, status: 401 });
  }
  const { kind: _kind, jti: _jti, exp: _exp, ...pending } = found.claims;
  const code = await ctx.mint.issueCode(pending);
  return redirect(withQuery(found.claims.redirect_uri, { code, state: found.claims.state }));
}

/** The pending request and the client's display name, if both still exist. */
async function open(ctx: AuthContext, sealed: string): Promise<Pending | null> {
  const claims = (await ctx.mint.sealer.unseal("request", sealed)) as Pending["claims"] | null;
  const clientId = String(claims?.client_id ?? "");
  const client = claims === null ? null : await ctx.clients.get(clientId);
  if (claims === null || client === null) {
    return null;
  }
  return { claims, name: client.client_name || clientId };
}

interface PageOptions {
  owner?: boolean;
  error?: string;
  status?: number;
}

function page(sealed: string, found: Pending, options: PageOptions): Response {
  return consentPage({
    client: found.name,
    redirectUri: found.claims.redirect_uri,
    request: sealed,
    ...options,
  });
}
