/** Shared by the routes that take the owner code as a bearer token. */
import type { AuthContext } from "./context.ts";
import { bearer } from "./http.ts";

/** 401 or 429 unless the request carries the owner code as a bearer token. */
export async function deny(ctx: AuthContext, request: Request): Promise<Response | null> {
  const verdict = await ctx.check.check(bearer(request));
  if (verdict === "locked") {
    return new Response("Too many wrong owner codes.", { status: 429 });
  }
  if (verdict === "wrong") {
    return new Response(null, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  }
  return null;
}
