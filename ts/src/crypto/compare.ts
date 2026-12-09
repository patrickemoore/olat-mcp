import { utf8 } from "./base64.ts";

/**
 * Whether ``a`` equals ``b``, in time that does not depend on where they differ.
 *
 * Both sides are hashed first, so the comparison also hides the length of the secret.
 */
export async function sameSecret(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) {
    diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  }
  return diff === 0;
}

/** The SHA-256 digest of the UTF-8 bytes of ``text``. */
export async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(text)));
}
