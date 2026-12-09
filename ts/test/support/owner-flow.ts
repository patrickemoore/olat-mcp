/** Steps of the OAuth flow, as a client and a browser would take them. */
import { expect } from "vitest";
import { toBase64Url, utf8 } from "../../src/crypto/base64.ts";
import { BASE, OWNER, type OwnerServer, REDIRECT } from "./owner-server.ts";

export const VERIFIER = `${"v".repeat(20)}erifier-0123456789-abcdefghijklmnop`;

/** The PKCE S256 challenge of ``verifier``. */
export async function challengeOf(verifier: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(verifier))));
}

/** The query parameters of ``url``. */
export function query(url: string | null): Record<string, string> {
  return Object.fromEntries(new URL(url ?? "").searchParams);
}

export async function register(server: OwnerServer, metadata: Record<string, unknown> = {}) {
  const body = { redirect_uris: [REDIRECT], token_endpoint_auth_method: "none", ...metadata };
  const response = await server.fetch("/register", { method: "POST", body: JSON.stringify(body) });
  expect(response.status).toBe(201);
  return (await response.json()) as Body;
}

/** The sealed pending request from the consent redirect. */
export async function authorize(server: OwnerServer, clientId: string, redirect = REDIRECT) {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirect,
    code_challenge: await challengeOf(VERIFIER),
    code_challenge_method: "S256",
    state: "st4te",
  });
  const response = await server.fetch(`/authorize?${params}`);
  expect(response.status).toBe(302);
  expect(response.headers.get("location")).toMatch(new RegExp(`^${BASE}/consent\\?`));
  return query(response.headers.get("location")).request ?? "";
}

export function consent(server: OwnerServer, request: string, code = OWNER) {
  return server.form("/consent", { request, owner_code: code });
}

export async function getCode(server: OwnerServer, clientId: string): Promise<string> {
  const response = await consent(server, await authorize(server, clientId));
  expect(response.status).toBe(302);
  const args = query(response.headers.get("location"));
  expect(args.state).toBe("st4te");
  return args.code ?? "";
}

export function exchange(server: OwnerServer, clientId: string, code: string) {
  const fields = { grant_type: "authorization_code", code, redirect_uri: REDIRECT };
  return server.form("/token", { ...fields, code_verifier: VERIFIER, client_id: clientId });
}

export function refresh(server: OwnerServer, clientId: string, token: string, extra = {}) {
  const fields = { grant_type: "refresh_token", refresh_token: token, client_id: clientId };
  return server.form("/token", { ...fields, ...extra });
}

/** A JSON response body, typed loosely for assertions. */
export interface Body {
  access_token: string;
  refresh_token: string;
  error: string;
  error_description: string;
  url: string;
  owner_code: string;
  client_id: string;
  client_secret: string;
  [field: string]: string;
}

export async function bodyOf(response: Response | Promise<Response>): Promise<Body> {
  return (await (await response).json()) as Body;
}
