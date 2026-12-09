/**
 * Checks that a request comes from one of the project's own Google service accounts.
 *
 * The Cloud Run service is public at the IAM level (Claude cannot send Google tokens), so a
 * route called by Google, such as the uptime check's /keepalive, checks the caller's
 * Google-signed OIDC token itself: signature, issuer, expiry and account. The audience is
 * checked only when given: the uptime check names a run.app URL the service cannot know,
 * while the budget's Pub/Sub push names the service's own URL.
 */
import { fromBase64Url, fromUtf8, utf8 } from "../../crypto/base64.ts";
import type { KeySource } from "./jwks.ts";

export const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const REQUIRED = ["exp", "iat", "aud", "iss", "email"];

/** The service account a route accepts, and the audience its tokens must name, if known. */
export interface Caller {
  email: string;
  audience?: string;
}

/** 401 without a bearer token, 403 for anyone else's token, null to go ahead. */
export async function refusal(
  request: Request,
  caller: Caller,
  keys: KeySource,
  now: () => number = Date.now,
): Promise<Response | null> {
  const [scheme = "", token = ""] = (request.headers.get("Authorization") ?? "").split(" ");
  if (scheme.toLowerCase() !== "bearer" || token === "") {
    return new Response(null, { status: 401 });
  }
  const allowed = await googleToken(token, caller, keys, now).catch(() => false);
  return allowed ? null : new Response(null, { status: 403 });
}

/** Whether ``token`` is a valid Google OIDC token of ``caller``. */
export async function googleToken(
  token: string,
  caller: Caller,
  keys: KeySource,
  now: () => number,
): Promise<boolean> {
  const [head = "", body = "", signature = ""] = token.split(".");
  const header = decodePart(head);
  const claims = decodePart(body);
  const key = header.alg === "RS256" ? await keys(String(header.kid)) : null;
  const sig = fromBase64Url(signature);
  if (key === null || sig === null || !REQUIRED.every((c) => c in claims)) {
    return false;
  }
  const signed = utf8(`${head}.${body}`);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, new Uint8Array(sig), signed);
  return valid && claimsAllowed(claims, caller, now() / 1000);
}

function claimsAllowed(claims: Record<string, unknown>, caller: Caller, now: number): boolean {
  const fresh = typeof claims.exp === "number" && claims.exp > now;
  const issuer = GOOGLE_ISSUERS.includes(String(claims.iss));
  const account = claims.email === caller.email && claims.email_verified === true;
  return fresh && issuer && account && audienceAllowed(claims.aud, caller.audience);
}

/** ``aud`` names ``audience`` (alone or in a list), or no audience is expected. */
function audienceAllowed(aud: unknown, audience: string | undefined): boolean {
  if (audience === undefined) {
    return true;
  }
  return Array.isArray(aud) ? aud.includes(audience) : aud === audience;
}

function decodePart(part: string): Record<string, unknown> {
  const bytes = fromBase64Url(part);
  const value: unknown = JSON.parse(bytes === null ? "null" : fromUtf8(bytes));
  if (typeof value !== "object" || value === null) {
    throw new Error("not a JWT");
  }
  return value as Record<string, unknown>;
}
