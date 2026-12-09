import { toBase64Url, utf8 } from "../crypto/base64.ts";

/** Whether ``verifier`` hashes to ``challenge`` under PKCE S256 (RFC 7636). */
export async function pkceMatches(verifier: string, challenge: string): Promise<boolean> {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) {
    return false;
  }
  const digest = await crypto.subtle.digest("SHA-256", utf8(verifier));
  return toBase64Url(new Uint8Array(digest)) === challenge;
}
