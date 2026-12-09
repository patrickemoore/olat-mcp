/**
 * Authenticated encryption of text with AES-GCM (a 96-bit random nonce per value).
 *
 * The output is base64url of nonce followed by ciphertext and tag, so it fits in URLs,
 * cookies and store values alike.
 */
import { fromBase64Url, fromUtf8, toBase64Url, utf8 } from "./base64.ts";

const NONCE = 12;

/** Encrypt ``text`` with ``key``. */
export async function encrypt(key: CryptoKey, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(NONCE));
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, utf8(text));
  const out = new Uint8Array(NONCE + sealed.byteLength);
  out.set(iv);
  out.set(new Uint8Array(sealed), NONCE);
  return toBase64Url(out);
}

/** Decrypt a value from :func:`encrypt`; null if it is forged, damaged or under another key. */
export async function decrypt(key: CryptoKey, value: string): Promise<string | null> {
  const bytes = fromBase64Url(value);
  if (bytes === null || bytes.length <= NONCE) {
    return null;
  }
  try {
    const iv = bytes.slice(0, NONCE);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, bytes.slice(NONCE));
    return fromUtf8(new Uint8Array(plain));
  } catch {
    return null;
  }
}
