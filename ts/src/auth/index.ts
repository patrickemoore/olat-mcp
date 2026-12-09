/**
 * Sign-in for the hosted server with an owner code instead of a third-party account.
 *
 * A tiny OAuth authorization server: clients register themselves (DCR), and every
 * authorization stops at a consent page that asks for the owner code. The same code lets
 * the student's laptop or browser push the OLAT session.
 */
import { authorize } from "./authorize.ts";
import { claim } from "./claim.ts";
import { showConsent, submitConsent } from "./consent.ts";
import type { AuthContext } from "./context.ts";
import { preflight } from "./cors.ts";
import { bearer } from "./http.ts";
import { METADATA_ROUTES } from "./metadata.ts";
import { pair, remember } from "./pairing.ts";
import { register } from "./register.ts";
import { clearSession, pushSession } from "./session-route.ts";
import { revoke, token } from "./token.ts";

export type { AuthContext, AuthSettings, Verifier } from "./context.ts";
export { createAuthContext } from "./context.ts";
export { challenge } from "./metadata.ts";

type Handler = (request: Request, ctx: AuthContext) => Promise<Response> | Response;

const cors = () => preflight();
const ROUTES: Record<string, Record<string, Handler>> = {
  "/register": { POST: register },
  "/authorize": { GET: authorize, POST: authorize },
  "/token": { POST: token },
  "/revoke": { POST: revoke },
  "/consent": { GET: showConsent, POST: submitConsent },
  "/pair": { POST: pair, OPTIONS: cors },
  "/remember": { GET: remember },
  "/session": { POST: pushSession, DELETE: clearSession, OPTIONS: cors },
  "/claim": { POST: claim, OPTIONS: cors },
  ...Object.fromEntries(
    Object.entries(METADATA_ROUTES).map(([path, page]) => [path, { GET: (_r, c) => page(c) }]),
  ),
};

/** The response of an auth route, or null when ``request`` is not for one. */
export async function handleAuthRoute(
  request: Request,
  ctx: AuthContext,
): Promise<Response | null> {
  const methods = ROUTES[new URL(request.url).pathname];
  if (methods === undefined) {
    return null;
  }
  const handler = methods[request.method];
  if (handler === undefined) {
    return new Response(null, { status: 405, headers: { Allow: Object.keys(methods).join(", ") } });
  }
  return handler(request, ctx);
}

/** Whether ``request`` carries a fresh, unrevoked access token of this instance. */
export async function verifyBearer(request: Request, ctx: AuthContext): Promise<boolean> {
  const value = bearer(request);
  return value !== "" && (await ctx.mint.open("access", value)) !== null;
}
