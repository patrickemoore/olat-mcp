/** A stand-in for Google's OIDC signing: a test RSA key and tokens signed with it. */
import { toBase64Url, utf8 } from "../../src/crypto/base64.ts";
import type { KeySource } from "../../src/hosts/google/jwks.ts";

export const KEEPALIVE = "service-123@gcp-sa-monitoring-notification.iam.gserviceaccount.com";
export const KID = "test-key";

const pair = (await crypto.subtle.generateKey(
  {
    name: "RSASSA-PKCS1-v1_5",
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: "SHA-256",
  },
  true,
  ["sign", "verify"],
)) as CryptoKeyPair;

/** The public key as a JWKS document, as Google serves it. */
export async function jwks(): Promise<{ keys: JsonWebKey[] }> {
  const jwk = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey;
  return { keys: [{ ...jwk, kid: KID, alg: "RS256", use: "sig" } as JsonWebKey] };
}

/** Hands out the test key for ``KID``. */
export const testKeys: KeySource = async (kid) => (kid === KID ? pair.publicKey : null);

const part = (value: unknown) => toBase64Url(utf8(JSON.stringify(value)));

/** A Google-style OIDC token from the uptime check, with ``overrides`` applied. */
export async function oidc(overrides: Record<string, unknown> = {}, header = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: "https://accounts.google.com",
    aud: "https://olat-mcp-abc.a.run.app",
    email: KEEPALIVE,
    email_verified: true,
    iat: now,
    exp: now + 300,
    ...overrides,
  };
  const signed = `${part({ alg: "RS256", kid: KID, ...header })}.${part(claims)}`;
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, utf8(signed));
  return `${signed}.${toBase64Url(new Uint8Array(signature))}`;
}
